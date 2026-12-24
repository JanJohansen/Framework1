/** Puts the script and the styles of the built page into the page itself, so that it is one file that can be opened anywhere. */
let page = await Bun.file("dist/index.html").text();
const read = (name: string) => Bun.file(`dist/${name}`).text();
const script = /<script type="module" crossorigin src="\.\/(.+?)"><\/script>\s*/.exec(page)!;
const styles = /<link rel="stylesheet" crossorigin href="\.\/(.+?)">/.exec(page)!;
const code = (await read(script[1]!)).replaceAll("</script", "<\\/script");
page = page.replace(script[0], "").replace(styles[0], "");
const css = await read(styles[1]!);
page = page.replace("</head>", () => `<style>${css}</style>\n</head>`).replace("</body>", () => `<script type="module">${code}</script>\n</body>`);
await Bun.write("dist/look.html", page);
console.log(`dist/look.html, ${Math.round(page.length / 1024)} kB`);
