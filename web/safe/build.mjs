// Makes the Safe to share page that comes with the app (cli/safe_page.blood) and the same thing as a tool for a coding agent
// (plugins/safe_to_share.json) out of the files next to this one. Run it after a change to any of them: node web/safe/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), top = path.join(here, '../..');
const read = (name) => fs.readFileSync(path.join(here, name), 'utf8').trim();

export const make = () => {
  const code = `${read('orca.js')}\n\n${read('safe.js').replace('export default (', 'const safe = (')}`;
  const page = read('page.html').replace('/*PARTS*/', () => code);
  if (page.includes('"#') || !page.includes('const safe = (')) throw new Error('the page can not go into a raw text as it is');
  const blood = `namespace repolen

// Made by web/safe/build.mjs. Change the files in web/safe, not this one.

/// Hides passwords, keys, names and folders in a text before somebody posts it. All of it happens in the page.
pub fn safe_page() -> Live {
    let l = Live { name: "safe_to_share", title: "Safe to share", icon: "eye.slash", place: "page", tall: 380, html: SAFE.trim().clone(), own: true }
    l.mark = sum_of("\${l.title} \${l.html}")
    l
}

const SAFE: str = r#"
${page}
"#
`;
  const plugin = {
    name: 'safe_to_share',
    about: "Hides passwords, keys, tokens, cookies, logins in links, email addresses and the user's own folder and user names in a text, and leaves the rest as it is. Use it on logs, chats, exports and error messages before they go into an issue, a post, a gist or a message. Marks such as [hidden password] show where something was. It can't know every secret, so look the result over. `also` is for more words to hide, such as a company's name.",
    takes: 'text:text, also:list?=[]',
    example: { text: 'open /Users/samdoe/code/app.js\npostgres://admin:hunter2@db.example.com/app\n{"password": "hunter2"}', also: ['Acme'] },
    bricks: [{ own: 'safe', about: 'Hides what should not be posted, with two functions of stablyai/orca (MIT)', takes: 'text:text, also:list', gives: 'text', in: { text: { given: 'text' }, also: { given: 'also' } }, code: `${code}\n\nexport default (text, also) => safe(text, also, redactSecretLike, redactLocalPaths);\n` }],
  };
  return { 'cli/safe_page.blood': blood, 'plugins/safe_to_share.json': `${JSON.stringify(plugin, null, 2)}\n` };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [name, text] of Object.entries(make())) { fs.mkdirSync(path.dirname(path.join(top, name)), { recursive: true }); fs.writeFileSync(path.join(top, name), text); console.log(name, text.length); }
