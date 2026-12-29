const { expect } = require("chai")
const crypto = require("crypto")
const fs = require("fs")
const http = require("http")
const os = require("os")
const path = require("path")
const { assert_valid_version, download_action } = require("../src/downloader/downloader")

const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex")

describe("downloader", () => {
  describe("assert_valid_version", () => {
    it("accepts a four-part version number", () => {
      assert_valid_version("132.0.6834.110")
    })

    for (const version of [
      "../132.0.6834.110",
      "132.0.6834.110/..",
      "132.0.6834.110?x=1",
      "132.0.6834.110 chrome-linux64.zip",
      "latest",
      "132.0.6834",
      undefined,
      132,
    ]) {
      it(`rejects ${JSON.stringify(version)}`, () => {
        expect(() => assert_valid_version(version)).to.throw("Invalid Chrome version")
      })
    }
  })

  describe("download_action", () => {
    const payload = Buffer.from("archive bytes")
    let server
    let saveDir

    beforeEach((done) => {
      saveDir = fs.mkdtempSync(path.join(os.tmpdir(), "shadowdriverjs-downloader-"))
      server = http.createServer((request, response) => response.end(payload))
      server.listen(0, "127.0.0.1", done)
    })

    afterEach((done) => {
      server.close(() => {
        fs.rmSync(saveDir, { recursive: true, force: true })
        done()
      })
    })

    const urlFor = (fileName) =>
      `http://127.0.0.1:${server.address().port}/${fileName}`
    const savedPath = () => path.join(saveDir, "chromedriver-linux64.zip")

    it("writes the file into the save directory and returns its path", async () => {
      const filePath = await download_action(urlFor("chromedriver-linux64.zip"), saveDir, sha256(payload))

      expect(filePath).to.equal(savedPath())
      expect(fs.readFileSync(filePath)).to.eql(payload)
    })

    it("downloads without a pinned SHA-256", async () => {
      const filePath = await download_action(urlFor("chromedriver-linux64.zip"), saveDir)

      expect(fs.readFileSync(filePath)).to.eql(payload)
    })

    it("removes the file and throws when the SHA-256 does not match", async () => {
      let error = null
      try {
        await download_action(urlFor("chromedriver-linux64.zip"), saveDir, sha256("other bytes"))
      } catch (caught) {
        error = caught
      }

      expect(error).to.be.an("error")
      expect(error.message).to.contain("Checksum mismatch")
      expect(fs.existsSync(savedPath())).to.equal(false)
    })

    it("refuses a URL whose last path segment would escape the save directory", async () => {
      let error = null
      try {
        await download_action(urlFor("chromedriver-linux64.zip") + "/..", saveDir, sha256(payload))
      } catch (caught) {
        error = caught
      }

      expect(error).to.be.an("error")
      expect(error.message).to.contain("Refusing to write outside of")
      expect(fs.readdirSync(saveDir)).to.eql([])
    })
  })
})
