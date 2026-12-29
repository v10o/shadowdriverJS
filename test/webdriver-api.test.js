const { expect } = require("chai")
const { WebElement } = require("selenium-webdriver/lib/webdriver")
require("../src/webdriver-api/webdriver-element-obj-api.js")

// element.waitFor() hands a wait condition to driver.wait(); a condition resolves to the
// element when it is satisfied and to null when it is not
function waitForCondition(name, { selected, enabled }) {
  let outcome
  const element = {
    isSelected: async () => selected,
    isEnabled: async () => enabled,
    isDisplayed: async () => true,
    getDriver: () => ({
      wait: async (condition) => {
        outcome = await condition.fn()
      },
    }),
  }
  return WebElement.prototype.waitFor
    .call(element, { condition: name, timeout: 1000 })
    .then(() => outcome)
}

describe("element.waitFor", () => {
  let logged
  beforeEach(() => {
    logged = console.log
    console.log = () => {}
  })
  afterEach(() => {
    console.log = logged
  })

  for (const name of ["selected", "elementIsSelected", "elementSelected"]) {
    it(`waits for a selected element with the condition "${name}"`, async () => {
      expect(await waitForCondition(name, { selected: true, enabled: true })).to.be.an("object")
      expect(await waitForCondition(name, { selected: false, enabled: true })).to.equal(null)
    })
  }

  for (const name of ["not selected", "elementIsNotSelected", "elementNotSelected"]) {
    it(`waits for an unselected element with the condition "${name}"`, async () => {
      expect(await waitForCondition(name, { selected: false, enabled: true })).to.be.an("object")
      expect(await waitForCondition(name, { selected: true, enabled: true })).to.equal(null)
    })
  }

  for (const name of ["disabled", "elementIsDisabled", "elementNotEnabled"]) {
    it(`waits for a disabled element with the condition "${name}"`, async () => {
      expect(await waitForCondition(name, { selected: false, enabled: false })).to.be.an("object")
      expect(await waitForCondition(name, { selected: false, enabled: true })).to.equal(null)
    })
  }

  it("rejects a condition it does not know", async () => {
    let error = null
    try {
      await waitForCondition("bogus", { selected: false, enabled: true })
    } catch (caught) {
      error = caught
    }

    expect(error).to.be.an("error")
    expect(error.message).to.equal("Invalid condition provided: bogus")
  })
})
