# Design reference

`ref-variant-a.jpg` is a mockup made by the project owner ("Variant A: Faithful 1930s"). It is a reference only.

## Panel to stage mapping

- Left panel, decks list: stage 2 deck tiles (thick ink outline, hard offset shadow, decorative zone on top, flat paper label, count pill).
- Middle panel, flashcard study: stages 4 and 4a flashcard look (stacked front and back cards, double outline, Know and Repeat pill buttons).
- Right panel, test mode: stage 6 test answers and the correct and wrong states (answer bars with check and cross icons).

## Rules

- The image is never embedded in the app and never copied pixel by pixel.
- Every shape is rebuilt with CSS and SVG from the tokens in `src/renderer/styles/tokens.css`.
- Texture and hatching live only on decorative zones, never behind text (reading area rule in docs/PLAN.md section 3).
- Fonts stay the three bundled OFL fonts.
- No asset, character, logo or font from any existing game or studio.
- `docs/` is not shipped in the installer.
