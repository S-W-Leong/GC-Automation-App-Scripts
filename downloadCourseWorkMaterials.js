/**
 * CONFIGURATION
 */
const COURSE_NAME = "AMCS2123 SPC (L)";       // 👈 Change this to the course title exactly as shown in Classroom
const MATERIAL_TITLE_KEYWORD = "Tutorial Questions"; // 👈 Substring to identify the material
const DOWNLOAD_FOLDER_PREFIX = "SPC2025_Practicals"; // 👈 Folder prefix where files will be stored in Drive

/**
 * Main entry point
 */
function downloadTutorialQuestionsByCourseName() {
  const courseId = getCourseIdByName_(COURSE_NAME);
  if (!courseId) {
    Logger.log("❌ Could not find course with name: " + COURSE_NAME);
    return;
  }
  Logger.log("✅ Found course: %s (id=%s)", COURSE_NAME, courseId);
  downloadTutorialMaterials_(courseId, MATERIAL_TITLE_KEYWORD);
}

/**
 * Find a Classroom course ID by matching its name/title.
 */
function getCourseIdByName_(courseName) {
  let pageToken = null;
  do {
    const resp = Classroom.Courses.list({ pageSize: 100, pageToken });
    const courses = resp.courses || [];
    for (const c of courses) {
      if (c.name && c.name.trim().toLowerCase() === courseName.trim().toLowerCase()) {
        return c.id;
      }
    }
    pageToken = resp.nextPageToken;
  } while (pageToken);
  return null;
}

/**
 * Download all Drive file attachments from the CourseWorkMaterial
 * whose title contains the given keyword.
 */
function downloadTutorialMaterials_(courseId, keyword) {
  let pageToken = null;
  let found = false;
  do {
    const resp = Classroom.Courses.CourseWorkMaterials.list(courseId, {
      pageSize: 50,
      pageToken
    });
    const materials = resp.courseWorkMaterial || [];
    for (const mat of materials) {
      if (mat.title && mat.title.toLowerCase().includes(keyword.toLowerCase())) {
        Logger.log("📄 Found material: %s (id=%s)", mat.title, mat.id);
        saveMaterialFiles_(mat, courseId);
        found = true;
      }
    }
    pageToken = resp.nextPageToken;
  } while (pageToken);

  if (!found) {
    Logger.log("❌ No CourseWorkMaterial matching keyword '%s' found in course %s", keyword, courseId);
  }
}

/**
 * Save files from a material into a Drive folder.
 */
function saveMaterialFiles_(mat, courseId) {
  if (!mat.materials) {
    Logger.log("   (no attachments)");
    return;
  }
  const parentFolder = getOrCreateFolder_(DOWNLOAD_FOLDER_PREFIX);

  for (const sub of mat.materials) {
    if (sub.driveFile) {
      const df = sub.driveFile.driveFile;
      const fileId = df.id;
      const file = DriveApp.getFileById(fileId);
      const blob = file.getBlob();
      const fname = file.getName();
      parentFolder.createFile(blob).setName(fname);
      Logger.log("   ✅ Saved Drive file: %s", fname);
    } else if (sub.link) {
      const url = sub.link.url;
      try {
        const resp = UrlFetchApp.fetch(url);
        const blob = resp.getBlob();
        const fname = mat.title.replace(/\s+/g, "_") + "_link.html";
        parentFolder.createFile(blob).setName(fname);
        Logger.log("   ✅ Saved link: %s", url);
      } catch (e) {
        Logger.log("   ⚠️ Failed to fetch link: %s", url);
      }
    } else {
      Logger.log("   ⚠️ Skipped unsupported material type: %s", JSON.stringify(sub));
    }
  }
}

/**
 * Helper: get or create a Drive folder
 */
function getOrCreateFolder_(folderName) {
  const existing = DriveApp.getFoldersByName(folderName);
  if (existing.hasNext()) {
    return existing.next();
  }
  return DriveApp.createFolder(folderName);
}
