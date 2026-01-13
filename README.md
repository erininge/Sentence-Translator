# N5 Sentence Translator (PWA)

A GitHub Pages friendly Progressive Web App for practicing translation of simple N5 sentences.

## Features
- Direction: EN→JP, JP→EN, or Mixed
- Answer type: Multiple choice, Written, or Mixed
- 5–20 questions per session
- **Never auto-advances** — you must press **Next** after checking feedback
- Offline support via Service Worker (PWA)

## Deploy on GitHub Pages
1. Create a repo (example: `n5-sentence-translator`)
2. Upload all files from this folder to the repo root
3. Repo → Settings → Pages → Deploy from branch → `main` → `/ (root)`
4. Open your GitHub Pages URL

## Add more sentences
Edit: `data/sentences.json`

Each item:
```json
{
  "id": 41,
  "en": "I like apples.",
  "en_alts": ["I like apples", "I like an apple."],
  "jp_plain": "りんごがすきです",
  "jp_display": "りんごが好(す)きです",
  "jp_alts": ["りんごが好きです"]
}
```

Notes:
- `jp_display` can include furigana like `私(わたし)`; grading ignores furigana parentheses.
- `*_alts` are optional extra acceptable answers.
