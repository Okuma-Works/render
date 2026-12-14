# render

Public render worker for Okuma Works. Runs minute-heavy jobs (carousel and motion-graphic renders) on GitHub
Actions using this repo's own render code.

**This repo is public.** It only ever receives content that is about to be published anyway.
No client work before public release, no figures, contacts, leads, research notes or secrets in files,
logs or artifacts. Finished renders go to private storage, never to public Actions artifacts.

## foreign-yield/

Reels and carousels of @foreignyield, rendered by `.github/workflows/foreign-yield.yml`. The producer pushes a piece's visual
files and a queue entry; the workflow publishes a release named after the entry with the silent video or the slides, which
the producer collects. These are posts about to be published, so the releases are public by design (Matteo, 2026-12-14).
Voice, music, scripts, sources and research are never pushed here.
