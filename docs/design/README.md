# Design reference

`ref-variant-a.jpg` is a mockup made by the project owner ("Variant A: Faithful 1930s"). It is a reference only.

## Panel to stage mapping

- Left panel, decks list: stage 2 deck tiles (light cream playing card with thick ink outline, crisp inner inset double-outline frame, hard offset shadow, thin decorative band on top, flat paper title area, warm vintage halftone lower zone, count pill on flat paper) inside a framed 1930s poster stage.
- Middle panel, flashcard study: stages 4 and 4a flashcard look (stacked front and back cards, double outline, Know and Repeat pill buttons). Requirement for Stage 4/4a: the back face of a FlashCard must display a compact header with the card's front title/term (plus a Front/Back indicator) on flat paper above the answer/definition, so context is preserved after flipping.
- Right panel, test mode: stage 6 test answers and the correct and wrong states (answer bars with check and cross icons).

## Rules

- The image is never embedded in the app and never copied pixel by pixel.
- Every shape is rebuilt with CSS and SVG from the tokens in `src/renderer/styles/tokens.css`.
- Texture and hatching live only on decorative zones, never behind text (reading area rule in docs/PLAN.md section 3).
- Fonts stay the three bundled OFL fonts.
- No asset, character, logo or font from any existing game or studio.
- `docs/` is not shipped in the installer.
