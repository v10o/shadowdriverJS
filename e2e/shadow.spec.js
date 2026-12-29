// End-to-end check of the ShadowDriverJS test API against a page that needs no network access.
// Run it with: node src/shadowRunner/runner.js exec shadow.conf.js --spec e2e/shadow.spec.js

const page =
  "data:text/html;charset=utf-8," +
  encodeURIComponent(`<!doctype html>
<html>
  <head><title>shadowdriver test page</title></head>
  <body>
    <h1 id="heading">ShadowDriverJS</h1>
    <input id="name" name="fullname" value="hello">
    <input type="checkbox" id="checked" checked>
    <input type="checkbox" id="unchecked">
    <button id="go" onclick="document.getElementById('out').textContent = 'clicked ' + document.getElementById('name').value">Go</button>
    <button id="blocked" disabled>Blocked</button>
    <a id="link" href="#heading">More info</a>
    <ul>
      <li class="item">one</li>
      <li class="item">two</li>
    </ul>
    <p id="out"></p>
  </body>
</html>`)

describe("ShadowDriverJS test API", async function () {
  beforeEach(async function () {
    await browser.get(page)
  })

  it("finds elements with every locator strategy", async function () {
    expect(await browser.getTitle()).to.equal("shadowdriver test page")

    const heading = await element(by.id("heading"))
    expect(await heading.getText()).to.equal("ShadowDriverJS")

    const byCss = await element(by.css("h1"))
    expect(await byCss.getAttribute("id")).to.equal("heading")

    const byXpath = await element(by.xpath("//h1"))
    expect(await byXpath.getAttribute("id")).to.equal("heading")

    const byName = await element(by.name("fullname"))
    expect(await byName.getAttribute("value")).to.equal("hello")

    const byText = await element(by.text("More info"))
    expect(await byText.getAttribute("id")).to.equal("link")

    const byLinkText = await element(by.linkText("More info"))
    expect(await byLinkText.getAttribute("id")).to.equal("link")

    const byPartialText = await element(by.partialText("info"))
    expect(await byPartialText.getAttribute("id")).to.equal("link")

    const byButtonText = await element(by.buttonText("Go"))
    expect(await byButtonText.getAttribute("id")).to.equal("go")
  })

  it("finds several elements with element.all", async function () {
    const items = await element.all(by.css(".item"))

    expect(items.length).to.equal(2)
    expect(await items[0].getText()).to.equal("one")
    expect(await items[1].getText()).to.equal("two")
  })

  it("clears and types into an element", async function () {
    const input = await element(by.css("#name"))

    await input.clear()
    expect(await input.getAttribute("value")).to.equal("")

    await input.sendKeys("shadowdriver")
    expect(await input.getAttribute("value")).to.equal("shadowdriver")
  })

  it("clicks an element", async function () {
    await element(by.css("#go")).click()

    expect(await element(by.css("#out")).getText()).to.equal("clicked hello")
  })

  it("clicks an element through JavaScript", async function () {
    await element(by.css("#go")).click({ jsClick: true })

    expect(await element(by.css("#out")).getText()).to.equal("clicked hello")
  })

  it("sends key presses with browser.actions and key", async function () {
    const input = await element(by.css("#name"))

    await input.clear()
    await browser.actions().click(input).keyDown(key.Shift).sendKeys("ab").keyUp(key.Shift).sendKeys("c").perform()

    expect(await input.getAttribute("value")).to.equal("ABc")
  })

  it("waits for the state of an element with waitFor", async function () {
    await element(by.css("#checked")).waitFor({ condition: "selected", timeout: 2000 })
    await element(by.css("#unchecked")).waitFor({ condition: "not selected", timeout: 2000 })
    await element(by.css("#unchecked")).waitFor({ condition: "elementIsNotSelected", timeout: 2000 })
    await element(by.css("#blocked")).waitFor({ condition: "disabled", timeout: 2000 })
    await element(by.css("#heading")).waitFor({ condition: "visible", timeout: 2000 })
  })

  it("fails a waitFor when the element never reaches the requested state", async function () {
    let error = null
    try {
      await element(by.css("#unchecked")).waitFor({ condition: "selected", timeout: 300 })
    } catch (caught) {
      error = caught
    }

    expect(error).to.be.an("error")
  })

  it("waits with the waitUntil conditions of selenium-webdriver", async function () {
    const heading = await element(by.css("#heading"))

    await browser.wait(waitUntil.elementIsVisible(heading), 2000)
    expect(await heading.isDisplayed()).to.equal(true)
  })
})
