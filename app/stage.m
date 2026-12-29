// Live pages: what an AI wrote or a piece of code draws, each in a web view that lies in the place the window keeps for it.
// A page has nothing but what it's handed: no internet, no files, no other pages, no windows of its own. It can say something
// to the app, and the app decides what comes of that. Everything here runs on the main thread.
#import <AppKit/AppKit.h>
#import <Network/Network.h>
#import <QuartzCore/QuartzCore.h>
#import <WebKit/WebKit.h>
#include <fcntl.h>
#include <unistd.h>

#define SLOTS 8
// A picture is said, too: a card of 1200 by 675 points is a few megabytes at most.
#define MOST_SAID 12000000
#define MOST_BYTES 24000000
#define MOST_WAITING 300

static int ends[2] = { -1, -1 };
static NSMutableArray<NSData *> *said;
static size_t said_bytes;

static void tell(int slot, NSString *json) {
    if (!said) said = [NSMutableArray array];
    // One that never stops talking is only heard until the app has caught up.
    if (said.count >= MOST_WAITING || json.length > MOST_SAID || said_bytes + json.length > MOST_BYTES) return;
    NSData *d = [[NSString stringWithFormat:@"%d\n%@", slot, json] dataUsingEncoding:NSUTF8StringEncoding];
    if (!d) return;
    said_bytes += d.length;
    [said addObject:d];
    char one = 1;
    (void)!write(ends[1], &one, 1);
}

@interface ReapoStage : NSObject <WKScriptMessageHandler, WKNavigationDelegate, WKURLSchemeHandler>
@property int slot;
@property(strong) NSView *box;
@property(strong) WKWebView *web;
@property(strong) NSMutableDictionary<NSString *, NSData *> *files;
@property(strong) WKWebViewConfiguration *setup;
@property BOOL opened;
- (void)raise;
@end

static ReapoStage *stages[SLOTS];
static WKContentRuleList *walls;
static BOOL no_walls;

static NSWindow *the_window(void) {
    for (NSWindow *w in NSApp.windows) if (w.delegate && w.contentView && w.styleMask & NSWindowStyleMaskTitled) return w;
    return nil;
}

static NSString *kind_of(NSString *path) {
    NSString *end = path.pathExtension.lowercaseString;
    NSDictionary *all = @{ @"html" : @"text/html", @"js" : @"text/javascript", @"mjs" : @"text/javascript", @"css" : @"text/css", @"json" : @"application/json", @"svg" : @"image/svg+xml", @"png" : @"image/png", @"jpg" : @"image/jpeg", @"wasm" : @"application/wasm" };
    return all[end] ?: @"text/plain";
}

@implementation ReapoStage
- (void)userContentController:(WKUserContentController *)c didReceiveScriptMessage:(WKScriptMessage *)m {
    if (m.frameInfo.isMainFrame && [m.body isKindOfClass:NSString.class]) tell(self.slot, m.body);
}
// Only with the second wall up: without it a page can still knock at a server by asking for a connection ahead of time.
- (void)raise {
    NSWindow *win = the_window();
    if (!self.setup || !walls || !win) return;
    [self.setup.userContentController addContentRuleList:walls];
    self.web = [[WKWebView alloc] initWithFrame:self.box.bounds configuration:self.setup];
    self.setup = nil;
    self.web.navigationDelegate = self;
    self.web.allowsMagnification = NO;
    self.web.allowsBackForwardNavigationGestures = NO;
    // The card behind it shows until the page has a ground of its own.
    [self.web setValue:@NO forKey:@"drawsBackground"];
    [self.box addSubview:self.web];
    [win.contentView addSubview:self.box positioned:NSWindowAbove relativeTo:nil];
    [self.web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:@"reapo://page/index.html"]]];
}
// The first page is the one it was given; from there it goes nowhere.
- (void)webView:(WKWebView *)w decidePolicyForNavigationAction:(WKNavigationAction *)a decisionHandler:(void (^)(WKNavigationActionPolicy))decide {
    NSURL *u = a.request.URL;
    BOOL own = [u.scheme isEqualToString:@"reapo"] && [u.path isEqualToString:@"/index.html"] && a.targetFrame.isMainFrame;
    decide(own ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}
- (void)webView:(WKWebView *)w didFinishNavigation:(WKNavigation *)n { self.box.hidden = NO; }
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)w { tell(self.slot, @"{\"error\":\"it used up too much memory or crashed\",\"dead\":true}"); }
- (void)webView:(WKWebView *)w startURLSchemeTask:(id<WKURLSchemeTask>)t {
    NSString *path = t.request.URL.path;
    NSData *d = self.files[path.length > 1 ? [path substringFromIndex:1] : @"index.html"];
    NSDictionary *heads = @{
        @"X-DNS-Prefetch-Control" : @"off", @"Content-Type" : [kind_of(path) stringByAppendingString:@"; charset=utf-8"], @"Cache-Control" : @"no-store",
        @"Content-Security-Policy" : @"default-src 'none'; script-src reapo: 'unsafe-inline' 'unsafe-eval' blob: data:; style-src reapo: 'unsafe-inline'; img-src reapo: data: blob:; font-src reapo: data:; media-src reapo: data: blob:; worker-src blob:; connect-src reapo: data: blob:; form-action 'none'; base-uri 'none'",
    };
    [t didReceiveResponse:[[NSHTTPURLResponse alloc] initWithURL:t.request.URL statusCode:d ? 200 : 404 HTTPVersion:@"HTTP/1.1" headerFields:heads]];
    [t didReceiveData:d ?: NSData.data];
    [t didFinish];
}
- (void)webView:(WKWebView *)w stopURLSchemeTask:(id<WKURLSchemeTask>)t {}
@end

static NSString *text_from(const unsigned char *p, size_t n) { return [[NSString alloc] initWithBytes:p length:n encoding:NSUTF8StringEncoding] ?: @""; }

// Where to listen for what pages say.
int reapo_stage_start(void) {
    if (ends[0] >= 0) return ends[0];
    if (pipe(ends)) return -1;
    for (int i = 0; i < 2; i++) { fcntl(ends[i], F_SETFL, O_NONBLOCK); fcntl(ends[i], F_SETFD, FD_CLOEXEC); }
    // A second wall behind the page's own rules. It takes a moment to be built, so it's begun before the first page.
    [WKContentRuleListStore.defaultStore compileContentRuleListForIdentifier:@"reapo" encodedContentRuleList:@"[{\"trigger\":{\"url-filter\":\"^https?:\"},\"action\":{\"type\":\"block\"}},{\"trigger\":{\"url-filter\":\"^wss?:\"},\"action\":{\"type\":\"block\"}},{\"trigger\":{\"url-filter\":\"^ftp:\"},\"action\":{\"type\":\"block\"}},{\"trigger\":{\"url-filter\":\"^file:\"},\"action\":{\"type\":\"block\"}}]" completionHandler:^(WKContentRuleList *l, NSError *e) {
        walls = l;
        no_walls = !l;
        for (int i = 0; i < SLOTS; i++) {
            if (!stages[i].setup) continue;
            if (l) [stages[i] raise]; else tell(i, @"{\"error\":\"live pages can't be locked in on this Mac, so they stay closed\",\"dead\":true}");
        }
    }];
    return ends[0];
}

// The next thing a page said, as `slot`, a line break and JSON. 0 when there's nothing, or minus the room it needs.
int reapo_stage_heard(unsigned char *out, size_t room) {
    if (!said.count) {
        char junk[256];
        while (read(ends[0], junk, sizeof junk) > 0) {}
        return 0;
    }
    NSData *d = said[0];
    if (d.length > room) return -(int)d.length;
    memcpy(out, d.bytes, d.length);
    [said removeObjectAtIndex:0];
    said_bytes -= d.length;
    return (int)d.length;
}

void reapo_stage_close(int slot) {
    if (slot < 0 || slot >= SLOTS || !stages[slot]) return;
    ReapoStage *s = stages[slot];
    [s.web stopLoading];
    [s.web.configuration.userContentController removeAllUserScripts];
    [s.web.configuration.userContentController removeScriptMessageHandlerForName:@"reapo"];
    [s.box removeFromSuperview];
    stages[slot] = nil;
}

// Hands a page one of its files. All of them come before it's opened.
void reapo_stage_file(int slot, const unsigned char *path, size_t path_len, const unsigned char *data, size_t len) {
    if (slot < 0 || slot >= SLOTS) return;
    if (stages[slot].opened) reapo_stage_close(slot);
    if (!stages[slot]) { stages[slot] = [ReapoStage new]; stages[slot].slot = slot; stages[slot].files = [NSMutableDictionary dictionary]; }
    stages[slot].files[text_from(path, path_len)] = [NSData dataWithBytes:data length:len];
}

// Opens the page `index.html`. `before` is what runs in it first. 0 when there's no window to put it in.
int reapo_stage_open(int slot, const unsigned char *before, size_t len) {
    if (slot < 0 || slot >= SLOTS || !stages[slot] || !the_window() || no_walls) return 0;
    ReapoStage *s = stages[slot];
    WKWebViewConfiguration *c = [WKWebViewConfiguration new];
    c.websiteDataStore = WKWebsiteDataStore.nonPersistentDataStore;
    if (@available(macOS 14.0, *)) {
        // Whatever got past the rules would end at a door nobody opens.
        nw_proxy_config_t dead = nw_proxy_config_create_http_connect(nw_endpoint_create_host("127.0.0.1", "9"), NULL);
        nw_proxy_config_set_failover_allowed(dead, false);
        c.websiteDataStore.proxyConfigurations = @[ dead ];
    }
    c.preferences.javaScriptCanOpenWindowsAutomatically = NO;
    c.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeAll;
    [c.userContentController addUserScript:[[WKUserScript alloc] initWithSource:text_from(before, len) injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:NO]];
    [c.userContentController addScriptMessageHandler:s name:@"reapo"];
    [c setURLSchemeHandler:s forURLScheme:@"reapo"];
    s.box = [[NSView alloc] initWithFrame:NSMakeRect(0, 0, 640, 420)];
    s.box.wantsLayer = YES;
    s.box.layer.masksToBounds = YES;
    // On a card, whose head is above it.
    s.box.layer.maskedCorners = kCALayerMinXMinYCorner | kCALayerMaxXMinYCorner;
    s.box.hidden = YES;
    s.setup = c;
    s.opened = YES;
    [s raise];
    return 1;
}

void reapo_stage_leave(void);

// Puts a page where the window keeps its place, in points from the top left. Only what's inside of the second box shows.
// With `shows` 2 it has the window to itself, so the keys are for it from the start.
void reapo_stage_place(int slot, float x, float y, float w, float h, float cx, float cy, float cw, float ch, float round, float scale, int shows) {
    if (slot < 0 || slot >= SLOTS || !stages[slot].web) return;
    ReapoStage *s = stages[slot];
    if (!shows || w < 1 || h < 1 || cw < 1 || ch < 1) {
        // A page that is put away can't keep the keys, or nothing could be typed anymore.
        if (!s.box.hidden) { reapo_stage_leave(); s.box.hidden = YES; }
        return;
    }
    NSView *root = s.box.superview;
    NSRect all = NSMakeRect(x * scale, y * scale, w * scale, h * scale);
    NSRect cut = NSIntersectionRect(all, NSMakeRect(cx * scale, cy * scale, cw * scale, ch * scale));
    if (NSIsEmptyRect(cut)) { s.box.hidden = YES; return; }
    CGFloat top = root.isFlipped ? cut.origin.y : root.bounds.size.height - NSMaxY(cut);
    NSRect box = NSMakeRect(cut.origin.x, top, cut.size.width, cut.size.height);
    NSRect web = NSMakeRect(all.origin.x - cut.origin.x, NSMaxY(cut) - NSMaxY(all), all.size.width, all.size.height);
    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    if (!NSEqualRects(s.box.frame, box)) s.box.frame = box;
    if (!NSEqualRects(s.web.frame, web)) s.web.frame = web;
    if (s.box.layer.cornerRadius != round * scale) s.box.layer.cornerRadius = round * scale;
    if (s.web.pageZoom != scale) s.web.pageZoom = scale;
    if (s.box.hidden && !s.web.loading) {
        s.box.hidden = NO;
        if (shows == 2) [s.box.window makeFirstResponder:s.web];
    }
    [CATransaction commit];
}

// Runs a line of script in the page: how the app tells it something.
void reapo_stage_tell(int slot, const unsigned char *script, size_t len) {
    if (slot < 0 || slot >= SLOTS || !stages[slot].opened) return;
    [stages[slot].web evaluateJavaScript:text_from(script, len) completionHandler:nil];
}

// A picture of the page as it is now, as a PNG in a file. It says so when that's there.
void reapo_stage_shot(int slot, const unsigned char *path, size_t len) {
    if (slot < 0 || slot >= SLOTS || !stages[slot].opened) return;
    NSString *to = text_from(path, len);
    [stages[slot].web takeSnapshotWithConfiguration:nil completionHandler:^(NSImage *image, NSError *e) {
        NSBitmapImageRep *dots = image ? [NSBitmapImageRep imageRepWithData:image.TIFFRepresentation] : nil;
        BOOL good = [[dots representationUsingType:NSBitmapImageFileTypePNG properties:@{}] writeToFile:to atomically:YES];
        NSData *json = [NSJSONSerialization dataWithJSONObject:@{ @"shot" : good ? to : @"" } options:0 error:nil];
        tell(slot, [[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding]);
    }];
}

// Gives the keys back to the window.
void reapo_stage_leave(void) {
    NSWindow *w = the_window();
    for (int i = 0; i < SLOTS; i++) {
        if (!stages[i].opened || ![w.firstResponder isKindOfClass:NSView.class] || ![(NSView *)w.firstResponder isDescendantOf:stages[i].box]) continue;
        for (NSView *v in w.contentView.subviews) if (v != stages[i].box && v.acceptsFirstResponder) { [w makeFirstResponder:v]; return; }
    }
}
