const axios = require("axios")
const crypto = require("crypto")
const { _conf } = require("../configParser/configParser")
const { _caps } = require("../browserManager/getCaps")
const path = require("path")
const fs = require("fs")
const os = require("os")
const { deleteFile } = require("../cleanup-engine/cleanup-engine")
const { unzipAndRename } = require("../utils/unzip")

// Chrome for Testing versions are four dot-separated numbers, e.g. 132.0.6834.110.
// The version becomes part of the download URL, so nothing else is accepted.
const VERSION_PATTERN = /^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$/
const SHA256_PATTERN = /^[0-9a-fA-F]{64}$/

function get_browser_information() {
  const to_be_downloaded = {
    browserName: null,
    version: null,
  }

  // Get configuration object
  const conf_file = _conf("./shadow.conf.js") // Assuming _conf is defined elsewhere
  const cap_from_conf = _caps(conf_file) // Assuming _caps is defined elsewhere

  if (cap_from_conf) {
    console.log(
      "Got the capabilities from the configuration file:",
      cap_from_conf
    )

    // Correctly assign values to the `to_be_downloaded` object
    if (cap_from_conf.browserName && cap_from_conf.version) {
      to_be_downloaded.browserName = cap_from_conf.browserName
      to_be_downloaded.version = cap_from_conf.version
    }
  }

  return to_be_downloaded
}

/**
 * Throws unless the value is a plain Chrome version number (four dot-separated numbers).
 * The version is placed in the download URL path, so path fragments such as ".." must never get through.
 * @param {string} version - Value of `capabilities.version` in the configuration file.
 */
function assert_valid_version(version) {
  if (typeof version !== "string" || !VERSION_PATTERN.test(version)) {
    throw new Error(
      `Invalid Chrome version "${version}": expected four dot-separated numbers, e.g. 132.0.6834.110`
    )
  }
}

/**
 * Reads the optional SHA-256 pins from the configuration file:
 * `capabilities.sha256 = { chrome: "<hex>", chromedriver: "<hex>" }`.
 * A pinned artifact is not extracted unless the downloaded file matches its pin.
 * @returns {object} - The pinned hashes; missing artifacts have no entry.
 */
function get_expected_checksums() {
  const cap_from_conf = _caps(_conf("./shadow.conf.js"))
  const sha256 = cap_from_conf.sha256 || {}

  for (const artifact of ["chrome", "chromedriver"]) {
    if (sha256[artifact] !== undefined && !SHA256_PATTERN.test(sha256[artifact])) {
      throw new Error(
        `Invalid SHA-256 for "${artifact}" in shadow.conf.js: expected 64 hexadecimal characters`
      )
    }
  }

  return sha256
}

function get_download_url() {
  const { browserName, version } = get_browser_information()
  console.log("browserName:", browserName, "Version:", version)

  if (browserName?.toLowerCase() !== "chrome") {
    throw new Error("Unsupported browser or version")
  }
  assert_valid_version(version)

  const base = `https://storage.googleapis.com/chrome-for-testing-public/${version}`
  return {
    chrome_mac: `${base}/mac-arm64/chrome-mac-arm64.zip`,
    chrome_windows: `${base}/win64/chrome-win64.zip`,
    chrome_linux: `${base}/linux64/chrome-linux64.zip`,
    chromedriver_mac: `${base}/mac-arm64/chromedriver-mac-arm64.zip`,
    chromedriver_windows: `${base}/win64/chromedriver-win64.zip`,
    chromedriver_linux: `${base}/linux64/chromedriver-linux64.zip`,
  }
}

function sha256_of_file(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256")
    fs.createReadStream(filePath)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", () => resolve(hash.digest("hex")))
  })
}

/**
 * Downloads a file into saveDir and returns the path of the downloaded file.
 * When expectedSha256 is given, the file is checked before it is returned and
 * removed if it does not match.
 * @param {string} url - URL of the file to download.
 * @param {string} saveDir - Directory the file is written to.
 * @param {string} [expectedSha256] - Hex encoded SHA-256 the file must have.
 * @returns {Promise<string>} - Path of the downloaded file inside saveDir.
 * @throws {Error} - Throws if the file would land outside saveDir, the download
 *   fails, or the file does not match expectedSha256.
 */
async function download_action(url, saveDir, expectedSha256) {
  const saveRoot = path.resolve(saveDir)
  const filePath = path.resolve(saveRoot, path.basename(url))

  // The file must be written directly inside saveDir, nowhere else
  if (path.dirname(filePath) !== saveRoot) {
    throw new Error(`Refusing to write outside of ${saveRoot}`)
  }

  try {
    if (!fs.existsSync(saveRoot)) {
      fs.mkdirSync(saveRoot, { recursive: true })
    }

    console.log(`Downloading from: ${url}`)
    console.log(`Saving to: ${filePath}`)

    const response = await axios({
      url,
      method: "GET",
      responseType: "stream",
    })

    const writer = fs.createWriteStream(filePath)

    response.data.pipe(writer)

    await new Promise((resolve, reject) => {
      writer.on("finish", resolve)
      writer.on("error", reject)
      response.data.on("error", reject)
    })

    console.log(`Downloaded successfully: ${filePath}`)

    const actualSha256 = await sha256_of_file(filePath)

    if (expectedSha256) {
      if (actualSha256 !== expectedSha256.toLowerCase()) {
        fs.rmSync(filePath, { force: true })
        throw new Error(
          `Checksum mismatch for ${path.basename(filePath)}: expected ${expectedSha256.toLowerCase()}, downloaded ${actualSha256}. The file was removed and not extracted.`
        )
      }
      console.log(`SHA-256 verified for ${path.basename(filePath)}`)
    } else {
      console.log(
        `No SHA-256 is pinned for ${path.basename(filePath)}. Its SHA-256 is ${actualSha256}.`
      )
    }

    return filePath
  } catch (error) {
    console.error(`Failed to download: ${url}`)
    throw error
  }
}

async function download_browser() {
  const browser_dir = path.resolve(process.cwd(), "./browser")
  const chromedriver_dir = path.resolve(process.cwd(), "./driver")
  const platform = os.platform()

  if (!["darwin", "win32", "linux"].includes(platform)) {
    console.error(`Unsupported platform: ${platform}`)
    process.exitCode = 1
    return
  }

  let urls, expected_checksums
  try {
    urls = get_download_url()
    expected_checksums = get_expected_checksums()
  } catch (error) {
    console.error("Error downloading browser or driver:", error.message)
    process.exitCode = 1
    return
  }

  // The existing browser and driver are removed only after the configuration has been validated
  await deleteFile({ file_path: "./browser", recursive: true, force: true })
  await deleteFile({ file_path: "./driver", recursive: true, force: true })

  try {
    console.log("URLs retrieved:", urls)
    let chrome_zip, chromedriver_zip
    if (platform === "darwin") {
      chrome_zip = await download_action(urls.chrome_mac, browser_dir, expected_checksums.chrome)
      chromedriver_zip = await download_action(urls.chromedriver_mac, chromedriver_dir, expected_checksums.chromedriver)
    } else if (platform === "win32") {
      chrome_zip = await download_action(urls.chrome_windows, browser_dir, expected_checksums.chrome)
      chromedriver_zip = await download_action(urls.chromedriver_windows, chromedriver_dir, expected_checksums.chromedriver)
    } else {
      chrome_zip = await download_action(urls.chrome_linux, browser_dir, expected_checksums.chrome)
      chromedriver_zip = await download_action(urls.chromedriver_linux, chromedriver_dir, expected_checksums.chromedriver)
    }
    console.log("All downloads completed successfully.")
    await unzipAndRename({
      zipFilePath: chrome_zip,
      extractToPath: browser_dir,
      newName: "browserBinary",
    })
    await unzipAndRename({
      zipFilePath: chromedriver_zip,
      extractToPath: chromedriver_dir,
      newName: "browserDriver",
    })
    await deleteFile({ file_path: chrome_zip, force: true })
    await deleteFile({ file_path: chromedriver_zip, force: true })
  } catch (error) {
    console.error("Error downloading browser or driver:", error.message)
    // A failed download must not look like a success to the shell or CI
    process.exitCode = 1
  }
}

module.exports = { assert_valid_version, download_action }

if (require.main === module) {
  download_browser()
}
