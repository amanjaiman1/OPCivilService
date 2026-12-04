import { continueRender, delayRender, staticFile } from "remotion";

/** Poppins and Comfortaa are the app's own faces (src/app/layout.tsx); Playfair Display is the editorial accent. All OFL. */
const FACES: [string, string, string, string][] = [
  ["Poppins", "Poppins-ExtraLight.ttf", "200", "normal"],
  ["Poppins", "Poppins-Light.ttf", "300", "normal"],
  ["Poppins", "Poppins-Regular.ttf", "400", "normal"],
  ["Poppins", "Poppins-Medium.ttf", "500", "normal"],
  ["Poppins", "Poppins-SemiBold.ttf", "600", "normal"],
  ["Poppins", "Poppins-Bold.ttf", "700", "normal"],
  ["Comfortaa", "Comfortaa-Variable.ttf", "300 700", "normal"],
  ["Playfair Display", "PlayfairDisplay-Variable.ttf", "400 900", "normal"],
  ["Playfair Display", "PlayfairDisplay-Italic-Variable.ttf", "400 900", "italic"],
  ["Kalam", "Kalam-Regular.ttf", "400", "normal"],
];

let loaded = false;
export function loadFonts() {
  if (loaded || typeof document === "undefined") return;
  loaded = true;
  const handle = delayRender("fonts");
  Promise.all(
    FACES.map(([family, file, weight, style]) => {
      const f = new FontFace(family, `url(${staticFile(`fonts/${file}`)})`, { weight, style });
      return f.load().then((face) => {
        (document.fonts as unknown as { add: (f: FontFace) => void }).add(face);
      });
    }),
  )
    .then(() => continueRender(handle))
    .catch((e) => {
      console.error(e);
      continueRender(handle);
    });
}
