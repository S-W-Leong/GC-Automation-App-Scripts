## GC Automation App Scripts

Google Apps Script utilities to automate downloading tutorial materials from Google Classroom and generating sample answers with Google Gemini. The workflow is:

1) Run a script to find Materials in a specific Classroom course and save the attachments to Google Drive
2) Run a script to upload the downloaded PDFs to Gemini and create a Google Doc containing Q&A-style sample answers

---

### Features
- **Classroom material fetch**: Searches a course by exact name and downloads files from CourseWorkMaterials matching a keyword
- **Drive export**: Saves attachments and links into a Drive folder you control
- **Gemini answers**: Uploads each PDF using the Gemini Files API and prompts the model to produce clear Q&A answers
- **Google Doc output**: Writes answers into a new Google Doc per PDF with basic Markdown formatting support (headings, lists, code blocks, tables, bold/italic)

---

## Prerequisites
- A Google Workspace or personal Google account with access to the target Google Classroom course
- Permission to use Google Drive and Classroom APIs
- A Gemini API key from Google AI Studio
- Apps Script project (standalone script) with access to Advanced Services and Cloud APIs as noted below

---

## Setup

### 1) Create or open an Apps Script project
- Go to Apps Script and create a new standalone project
- Add two script files and paste your code into `downloadCourseWorkMaterials.js` and `generateAnswers.js`

### 2) Enable Advanced Google services
- In Apps Script: Services (puzzle piece icon) → Advanced Google services
  - Enable Classroom API
- In the Google Cloud Console (top link in the same dialog):
  - Enable the Classroom API
  - Ensure the Drive API is enabled (usually enabled by default for DriveApp; enabling explicitly is recommended)

### 3) Required scopes
Apps Script will auto-prompt the first time you run the functions. These scripts use:
- Classroom: read course list and CourseWorkMaterials
- Drive: read and write files/folders
- UrlFetchApp: external HTTP requests (Gemini API)

If you lock scopes manually, include at least:
- https://www.googleapis.com/auth/classroom.courses.readonly
- https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly
- https://www.googleapis.com/auth/drive
- https://www.googleapis.com/auth/script.external_request

### 4) Gemini API key
- Get a key from Google AI Studio
- In `generateAnswers.js`, set `GEMINI_API_KEY` to your key
  - Recommended: store the key in Apps Script Properties and read it at runtime rather than hardcoding

Example (optional, replace constant usage with this if you prefer):
```javascript
function getGeminiKey_() {
  return PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
}
```
Then set the property in Apps Script: Project settings → Script properties → Add `GEMINI_API_KEY`

---

## Configuration

### `downloadCourseWorkMaterials.js`
- `COURSE_NAME`: exact course title as seen in Classroom
- `MATERIAL_TITLE_KEYWORD`: substring to match CourseWorkMaterials by title (e.g., "Tutorial Questions")
- `DOWNLOAD_FOLDER_PREFIX`: Drive folder name where downloaded files are saved

### `generateAnswers.js`
- `GEMINI_API_KEY`: your Gemini key
- `GEMINI_MODEL`: default `gemini-2.5-flash-lite` (cost-effective). You can switch to `gemini-2.5-pro` for stronger reasoning
- `SOURCE_FOLDER_PREFIX`: Drive folder containing your PDFs (should match what you set/downloaded earlier)
- `ANSWERS_FOLDER_NAME`: Drive folder where the generated Google Docs will be placed

---

## How it works

### Download materials from Classroom
- Looks up the course ID by exact name
- Lists CourseWorkMaterials and filters titles by `MATERIAL_TITLE_KEYWORD`
- For each matching material:
  - Saves attached Drive files into `DOWNLOAD_FOLDER_PREFIX`
  - For external links, fetches the URL and saves an HTML snapshot

Entry points and utilities:
- `downloadTutorialQuestionsByCourseName()`: main function to run
- `getCourseIdByName_(courseName)`: resolves course ID
- `downloadTutorialMaterials_(courseId, keyword)`: iterates materials and saves
- `saveMaterialFiles_(mat, courseId)`: downloads attachments/links
- `getOrCreateFolder_(folderName)`: Drive folder helper

### Generate sample answers with Gemini
- Iterates PDFs in `SOURCE_FOLDER_PREFIX`
- Uploads each file via Gemini Files API (multipart upload)
- Calls `models/{GEMINI_MODEL}:generateContent` with a prompt to produce Q&A-style answers
- Creates a Google Doc named "<original> (ANSWERS)" and inserts formatted content
- Moves the Doc into `ANSWERS_FOLDER_NAME`

Entry points and utilities:
- `generateSampleAnswersFromPDFs()`: main function to run
- `uploadPdfToGemini_(fileId)`: uploads Drive file to Gemini Files API and returns a `fileUri`
- `callGeminiWithFile_(fileUri, mimeType, instruction, model)`: requests generation using the uploaded file reference
- `insertMarkdown(doc, markdown)`: writes headings, lists, code blocks, tables, and basic bold/italic into a Google Doc
- `getOrCreateFolder_(name)`: Drive folder helper

---

## Usage

1) Adjust configuration constants in both scripts as needed
2) Run `downloadTutorialQuestionsByCourseName()`
   - Confirm the Drive folder `DOWNLOAD_FOLDER_PREFIX` is created and populated with PDFs/HTML snapshots
3) Run `generateSampleAnswersFromPDFs()`
   - A new Doc per PDF will be created and moved to `ANSWERS_FOLDER_NAME`

Tip: You can run these from the Apps Script editor or bind them to Apps Script executions (e.g., custom menu or a time-based trigger—though Classroom downloads generally make most sense manually).

---

## Output
- Downloaded files appear in the Drive folder named `DOWNLOAD_FOLDER_PREFIX`
- Answer documents appear in the Drive folder named `ANSWERS_FOLDER_NAME`, one Doc per input PDF, titled "<filename> (ANSWERS)"
- The answer content aims for a clean Q&A structure; basic Markdown in the model output is translated into Google Docs formatting

---

## Notes and limitations
- The Classroom query matches course name exactly (case-insensitive). Ensure `COURSE_NAME` is correct
- Only CourseWorkMaterials are scanned (not Assignments). Adjust logic if needed
- The Gemini upload expects PDFs. Add types and prompts to handle other formats if required
- The Markdown-to-Docs converter is intentionally simple and covers common patterns (headings, lists, code blocks, tables, bold/italic); complex Markdown may require enhancements
- Links in CourseWorkMaterials are fetched and stored as HTML snapshots; some sites may block fetching

---

## Troubleshooting
- "No source folder found": Ensure `SOURCE_FOLDER_PREFIX` matches the Drive folder name containing PDFs
- "Could not find course": Verify `COURSE_NAME` matches exactly what Classroom displays
- Gemini error in Doc: The generation response is logged and any API error body is inserted into the Doc for visibility; confirm key, model, and that the Files API endpoint is reachable
- Permission prompts or failures: Re-authorize the script and ensure Classroom and Drive APIs are enabled in both Apps Script Advanced Services and Cloud Console
- Empty output: Check the PDF legibility (scanned images may require OCR before good results)

---

## Security and costs
- Store your Gemini key in Script Properties rather than in source code when possible
- Running Gemini requests consumes quota and may incur costs—monitor usage in Google AI Studio
- Classroom and Drive scopes grant broad access. Limit usage to the intended account and folders

---

## Extending
- Support other file types (Docs, Slides) by exporting to PDF before upload
- Add batching/concurrency controls or backoff for large courses
- Add a custom prompt per course/material via Drive file metadata
- Write results back to the original folder structure or add a spreadsheet index of outputs
- Switch models (`gemini-2.5-pro`) for higher-quality reasoning where needed

---

## Quick reference
- Run `downloadTutorialQuestionsByCourseName()` first
- Then run `generateSampleAnswersFromPDFs()`
- Configure folder names and course keyword constants before running

---

## Disclaimer
These scripts are provided for personal/educational automation. Review and validate generated answers for accuracy and academic integrity before use or sharing.
