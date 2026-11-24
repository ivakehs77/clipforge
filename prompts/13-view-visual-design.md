# 13 Visual design

**MVC part:** View. **Became:** `frontend/src/styles/*.css`, `components/Layout.tsx` (logo), `components/RotatingWord.tsx`, the headline in `UploadPage.tsx`, `public/favicon.svg`.

## Context
The screens from prompts 11 and 12, and screenshots of them.

## Stage 1, plan (no code)
```text
You are a senior product designer. The app works, but its purple and cyan gradients and glow
look AI generated. Plan a professional look for video software: the color tokens, type,
component shapes, and the one or two catchy details. A list, no CSS yet.
```

Plan we used:
```text
Colors: black and graphite panels, off white text, thin borders, ONE muted amber accent
        (#e0a245) only for active things: progress, current step, focus, the slider.
        Green only for done, red only for errors. No gradients, no glow.
Type:   system font for text, monospace for timecodes, timers, scores, and status tags.
Shapes: centered headline section, pill shaped tabs, inputs, and buttons, rounded cards.
Catchy: a headline ("Turn hours of gameplay into clips worth posting."), a "ClipForge for
        creators" tag whose last word keeps changing, and a clip logo with in and out marks.
```

## Stage 2, implement
```text
Restyle through the CSS files and keep every class name, text, and behavior the browser
checks rely on. The changing word must not change the line's width, and must stay still
when the user asks for reduced motion. Buttons and tabs stay at least 44 px tall on phones.
```

## Verify
* All 35 `npm run check:ui` checks pass (they caught 36 px tabs on a 320 px phone once).
* No sideways scrolling at 375 px.

## From the real session
> "Still the fornt ui looks ai Lets makea. rpofession real software kind with no bright colors but catchy" (PR #17)

> "mention a good ui sayiong clipforge for creators maybe like marquee or moving animayion like you know coming and disappering text" (PR #18)

> "alos later use our /frontend-design pluggin to make it profession" (PR #19)
