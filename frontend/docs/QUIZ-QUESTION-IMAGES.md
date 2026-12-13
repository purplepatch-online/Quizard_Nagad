# Quiz question images

CMS image questions use a leading Markdown image in the existing `question` string: `![caption](https://host/image.jpg)`, a newline, then the question prompt. The player question API already preserves this field; no API or database changes are required.

`src/utils/questionPresentation.js` parses this format for both admin question previews and the active quiz. Ordinary text questions retain their original text. Only HTTP/HTTPS image markup is recognized; HTML is never interpreted.

The quiz's `QuizQuestionPrompt` displays the image above the prompt with a bounded height and `object-contain`, preserving the complete picture and keeping options accessible on mobile. It requests the active image eagerly with high fetch priority. The caption supplies alternative text and an optional visible caption. A failed image shows a short status message while retaining the question text and options. A different subsequent image can load normally.

The round timer and answer submission remain unchanged. Image availability depends on the source host; this implementation does not wait for an image before starting the quiz timer.

Verification: `node --experimental-vm-modules --test tests/question-image.test.mjs` covers image parsing, Bengali text, CRLF, ordinary/malformed questions, actual quiz component rendering, image failure and transitions to later questions. Run `npm run build` for production compilation.
