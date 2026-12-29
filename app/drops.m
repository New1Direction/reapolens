// Links and folders dragged into the window from other apps. Blood's window doesn't know about them, so the window's
// delegate learns it here. Everything runs on the main thread; the pipe only wakes the window's loop.
#import <AppKit/AppKit.h>
#import <objc/runtime.h>
#include <fcntl.h>
#include <unistd.h>

static int ends[2] = { -1, -1 };
static NSString *held;
static int over;

static void wake(void) { char one = 1; (void)!write(ends[1], &one, 1); }

static NSString *text_of(NSPasteboard *board) {
    NSMutableArray<NSString *> *lines = [NSMutableArray array];
    for (NSURL *u in [board readObjectsForClasses:@[ NSURL.class ] options:nil]) {
        NSString *line = u.isFileURL ? u.path : u.absoluteString;
        if (line.length) [lines addObject:line];
    }
    if (lines.count) return [lines componentsJoinedByString:@"\n"];
    return [board stringForType:NSPasteboardTypeString];
}

static NSDragOperation entered(id self, SEL cmd, id<NSDraggingInfo> info) {
    NSDragOperation can = info.draggingSourceOperationMask;
    if (!over) { over = 1; wake(); }
    return can & NSDragOperationCopy ? NSDragOperationCopy : can & NSDragOperationLink ? NSDragOperationLink : can & NSDragOperationGeneric;
}

static void left(id self, SEL cmd, id<NSDraggingInfo> info) { if (over) { over = 0; wake(); } }

static BOOL ready(id self, SEL cmd, id<NSDraggingInfo> info) { return YES; }

static BOOL dropped(id self, SEL cmd, id<NSDraggingInfo> info) {
    held = [text_of(info.draggingPasteboard) copy];
    over = 0;
    wake();
    return held.length > 0;
}

// Where to listen: a file descriptor that has something to read when a drag comes, goes or drops. -1 until there's a window.
int reapo_drops_start(void) {
    if (!NSApp) return -1;
    for (NSWindow *w in NSApp.windows) {
        id d = w.delegate;
        if (!w.isVisible || !d) continue;
        if (ends[0] < 0) {
            if (pipe(ends)) return -1;
            for (int i = 0; i < 2; i++) { fcntl(ends[i], F_SETFL, O_NONBLOCK); fcntl(ends[i], F_SETFD, FD_CLOEXEC); }
        }
        Class c = object_getClass(d);
        class_addMethod(c, @selector(draggingEntered:), (IMP)entered, "Q@:@");
        class_addMethod(c, @selector(draggingUpdated:), (IMP)entered, "Q@:@");
        class_addMethod(c, @selector(draggingExited:), (IMP)left, "v@:@");
        class_addMethod(c, @selector(prepareForDragOperation:), (IMP)ready, "B@:@");
        class_addMethod(c, @selector(performDragOperation:), (IMP)dropped, "B@:@");
        // The window remembers what its delegate can do, so it has to look again.
        w.delegate = nil;
        w.delegate = d;
        [w registerForDraggedTypes:@[ NSPasteboardTypeURL, NSPasteboardTypeFileURL, NSPasteboardTypeString ]];
        return ends[0];
    }
    return -1;
}

// What was dropped since the last look, cut to `room` bytes. -1 when a drag only came over the window, -2 when it left.
int reapo_drops_take(unsigned char *out, int room) {
    char junk[64];
    while (read(ends[0], junk, sizeof junk) > 0) {}
    if (!held) return over ? -1 : -2;
    NSData *d = [held dataUsingEncoding:NSUTF8StringEncoding];
    held = nil;
    int n = (int)MIN(d.length, (NSUInteger)room);
    memcpy(out, d.bytes, n);
    return n;
}
