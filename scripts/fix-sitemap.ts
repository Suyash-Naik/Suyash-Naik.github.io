// Post-render: tidy sitemap.xml / robots.txt for Search Console.
// Runs on Quarto's bundled Deno, so no extra dependencies are needed.
//
// 1. Quarto lists folder index pages as ".../index.html" in sitemap.xml, but the
//    pages' <link rel="canonical"> points at ".../". Search Console then flags
//    "Duplicate without user-selected canonical". Rewrite them to the folder form.
// 2. Other project sites are served under this domain (separate GitHub Pages
//    repos). Google only reads robots.txt at the domain root, so their own
//    robots.txt files are ignored. Point to their sitemaps from ours, and list
//    pages of projects that have no sitemap directly in ours.

const SITE = "https://suyashnaik.com";

// Project sites that publish their own sitemap.xml (kept up to date by their builds).
const EXTERNAL_SITEMAPS = [`${SITE}/DeskPets/sitemap.xml`];

// Pages of project sites without a sitemap; added to ours.
const EXTRA_URLS = [
  `${SITE}/fitbit-calendar-sync/`,
  `${SITE}/fitbit-calendar-sync/guide.html`,
  `${SITE}/DeskPets/`,
  `${SITE}/DeskPets/guide/getting-started.html`,
  `${SITE}/DeskPets/guide/pets-and-states.html`,
  `${SITE}/DeskPets/guide/pomodoro.html`,
  `${SITE}/DeskPets/guide/controls.html`,
  `${SITE}/DeskPets/guide/configuration.html`,
  `${SITE}/DeskPets/internals/how-it-works.html`,
  `${SITE}/DeskPets/internals/built-with-agents.html`,
  `${SITE}/DeskPets/internals/art-pipeline.html`,
  `${SITE}/DeskPets/internals/generating-sprites.html`,
  `${SITE}/DeskPets/internals/contributing.html`,
  `${SITE}/DeskPets/project/about.html`,
  `${SITE}/DeskPets/project/roadmap.html`,
  `${SITE}/DeskPets/project/known-limitations.html`,
  `${SITE}/DeskPets/project/download.html`,
];

const outDir = Deno.env.get("QUARTO_PROJECT_OUTPUT_DIR") ?? "_site";

function edit(file: string, fn: (text: string) => string) {
  const path = `${outDir}/${file}`;
  let text: string;
  try {
    text = Deno.readTextFileSync(path);
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) return; // partial render: file not produced
    throw e;
  }
  const updated = fn(text);
  if (updated !== text) Deno.writeTextFileSync(path, updated);
}

edit("sitemap.xml", (xml) => {
  xml = xml.replace(/(<loc>[^<]*\/)index\.html(<\/loc>)/g, "$1$2");
  const missing = EXTRA_URLS.filter((u) => !xml.includes(`<loc>${u}</loc>`));
  const entries = missing.map((u) => `  <url>\n    <loc>${u}</loc>\n  </url>\n`).join("");
  return xml.replace("</urlset>", `${entries}</urlset>`);
});

// Quarto writes internal links to folder index pages as ".../index.html"; Google
// crawls those, then reports them as "Alternative page with proper canonical tag".
// Link to the canonical folder form instead (relative links only).
function walkHtml(dir: string): string[] {
  const files: string[] = [];
  for (const entry of Deno.readDirSync(dir)) {
    const p = `${dir}/${entry.name}`;
    if (entry.isDirectory) files.push(...walkHtml(p));
    else if (entry.name.endsWith(".html")) files.push(p);
  }
  return files;
}

for (const file of walkHtml(outDir)) {
  edit(file.slice(outDir.length + 1), (html) =>
    html.replace(
      /href="(?![a-z]+:|\/\/|#)((?:[^"#?]*\/)?)index\.html(?=[#?"])/gi,
      (_m, dir: string) => `href="${dir || "./"}`,
    ));
}

edit("robots.txt", (txt) => {
  const missing = EXTERNAL_SITEMAPS.filter((u) => !txt.includes(`Sitemap: ${u}`));
  if (missing.length === 0) return txt;
  return txt.trimEnd() + "\n" + missing.map((u) => `Sitemap: ${u}`).join("\n") + "\n";
});
