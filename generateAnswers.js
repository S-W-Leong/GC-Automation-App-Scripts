/**
 * CONFIGURATION
 */
const GEMINI_API_KEY = "KEY"; // replace with your Gemini API key
const GEMINI_MODEL = "gemini-2.5-flash-lite"; // Most cost effective; use 2.5-pro if you need better reasoning
const SOURCE_FOLDER_PREFIX = "TestFolder"; // your download folder name
const ANSWERS_FOLDER_NAME = "TestFolderOutput";

/**
 * Main entry point
 */
function generateSampleAnswersFromPDFs() {
  // 1. Locate the source folder (downloaded PDFs)
  const folders = DriveApp.getFoldersByName(SOURCE_FOLDER_PREFIX);
  if (!folders.hasNext()) {
    Logger.log("❌ No source folder found with name: " + SOURCE_FOLDER_PREFIX);
    return;
  }
  const srcFolder = folders.next();

  // 2. Create/get the "Sample Answers" folder
  const ansFolder = getOrCreateFolder_(ANSWERS_FOLDER_NAME);

  // 3. Process each PDF
  const files = srcFolder.getFilesByType(MimeType.PDF);
  while (files.hasNext()) {
    const file = files.next();
    Logger.log("📄 Processing: " + file.getName());

    // 4. Upload to Gemini Files API
    const fileUri = uploadPdfToGemini_(file.getId());
    if (!fileUri) {
      Logger.log("⚠️ Skipping file, upload failed: " + file.getName());
      continue;
    }

    // 5. Ask Gemini to generate answers
    const prompt = "Read this tutorial file and generate sample answers for each question in clear Q&A format. " +
                   "Include both the original questions and the sample answers.";
    const answers = callGeminiWithFile_(fileUri, "application/pdf", prompt, GEMINI_MODEL);

    // 6. Create Google Doc with answers
    const docName = file.getName().replace(/\.pdf$/i, "") + " (ANSWERS)";
    const doc = DocumentApp.create(docName);
    insertMarkdown(doc, answers); // Insert markdown into docs rather than raw text
    doc.saveAndClose();

    // 7. Move the doc into the Sample Answers folder
    const docFile = DriveApp.getFileById(doc.getId());
    ansFolder.addFile(docFile);
    DriveApp.getRootFolder().removeFile(docFile);
    Logger.log("✅ Created answers doc: " + docName);
  }
}

/**
 * Upload a Drive PDF to Gemini Files API (binary-safe)
 */
function uploadPdfToGemini_(fileId) {
  const file = DriveApp.getFileById(fileId);
  const blob = file.getBlob();

  const boundary = "foo_bar_baz";
  const metadata = { file: { displayName: file.getName() } };

  // Multipart body: metadata + binary + closing boundary
  const bodyStart =
    "--" + boundary + "\r\n" +
    "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
    JSON.stringify(metadata) + "\r\n" +
    "--" + boundary + "\r\n" +
    "Content-Type: application/pdf\r\n\r\n";

  const bodyEnd = "\r\n--" + boundary + "--";

  const payload = Utilities.newBlob(bodyStart).getBytes()
    .concat(blob.getBytes())
    .concat(Utilities.newBlob(bodyEnd).getBytes());

  const options = {
    method: "post",
    contentType: "multipart/related; boundary=" + boundary,
    payload: payload,
    muteHttpExceptions: true
  };

  const url = "https://generativelanguage.googleapis.com/upload/v1beta/files?uploadType=multipart&key=" + GEMINI_API_KEY;
  const response = UrlFetchApp.fetch(url, options);
  Logger.log("📤 Upload response: " + response.getContentText());

  const result = JSON.parse(response.getContentText());

  // me tryna debug
  // const statusCode = response.getResponseCode();
  // Logger.log(statusCode);

  return result.file.uri || null;
}

/**
 * Call Gemini with a file reference
 */
function callGeminiWithFile_(fileUri, mimeType, instruction, model) {
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + GEMINI_API_KEY;

  const payload = {
    contents: [
      {
        parts: [
          { fileData: { mimeType: mimeType, fileUri: fileUri } },
          { text: instruction }
        ]
      }
    ]
  };

  const options = {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  const response = UrlFetchApp.fetch(url, options);
  Logger.log("🤖 Gemini response: " + response.getContentText());

  const result = JSON.parse(response.getContentText());
  try {
    return result.candidates[0].content.parts[0].text;
  } catch (e) {
    return "⚠️ Gemini error: " + response.getContentText();
  }
}

/**
 * Utility: Get or create folder
 */
function getOrCreateFolder_(name) {
  const folders = DriveApp.getFoldersByName(name);
  return folders.hasNext() ? folders.next() : DriveApp.createFolder(name);
}

/**
 * Utility: Insert Markdown 
 */

function insertMarkdown(doc, markdown) {
  const body = doc.getBody();
  const lines = markdown.split("\n");
  let inCodeBlock = false;
  let codeBlockBuffer = [];

  lines.forEach(line => {
    // Handle code blocks
    if (line.trim().startsWith("```")) {
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeBlockBuffer = [];
      } else {
        // End of code block
        const codeText = codeBlockBuffer.join("\n");
        const para = body.appendParagraph(codeText);
        para.setFontFamily("Courier New");
        para.setBackgroundColor("#f5f5f5");
        inCodeBlock = false;
      }
      return;
    }

    if (inCodeBlock) {
      codeBlockBuffer.push(line);
      return;
    }

    // Handle tables (lines with pipes `|`)
    if (line.includes("|") && line.match(/^\s*\|/)) {
      const cells = line.split("|").slice(1, -1).map(c => c.trim());
      let table = body.getTables().pop();
      if (!table || table.getRow(0).getCell(0).getText() === "") {
        table = body.appendTable();
      }
      const row = table.appendTableRow();
      cells.forEach(cell => row.appendTableCell(cell));
      return;
    }

    // Headings
    if (line.startsWith("### ")) {
      body.appendParagraph(line.replace("### ", "")).setHeading(DocumentApp.ParagraphHeading.HEADING3);
    } else if (line.startsWith("## ")) {
      body.appendParagraph(line.replace("## ", "")).setHeading(DocumentApp.ParagraphHeading.HEADING2);
    } else if (line.startsWith("# ")) {
      body.appendParagraph(line.replace("# ", "")).setHeading(DocumentApp.ParagraphHeading.HEADING1);

    // Lists
    } else if (line.startsWith("- ")) {
      body.appendListItem(line.replace("- ", "")).setGlyphType(DocumentApp.GlyphType.BULLET);
    } else if (line.match(/^\d+\. /)) {
      body.appendListItem(line.replace(/^\d+\. /, "")).setGlyphType(DocumentApp.GlyphType.NUMBER);

    // Bold/Italic inline formatting
    } else {
      let text = line;
      let para = body.appendParagraph("");

      // Bold
      text = text.replace(/\*\*(.*?)\*\*/g, (_, g1) => {
        para.appendText(g1).setBold(true);
        return "";
      });

      // Italic
      text = text.replace(/\*(.*?)\*/g, (_, g1) => {
        para.appendText(g1).setItalic(true);
        return "";
      });

      // Add remaining plain text
      if (text.trim() !== "") {
        para.appendText(text);
      }
    }
  });
}

