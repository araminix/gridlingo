import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CATALOG } from "../src/lessons/catalog.ts";

// Any uncaught error in the page fails the test that caused it
let pageErrors: string[] = [];
test.beforeEach(({ page }) => {
    pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => message.type() === "error" && pageErrors.push(message.text()));
});
test.afterEach(() => {
    expect(pageErrors, "errors in the page").toEqual([]);
});

/** A first-time visitor in English, in the light theme. */
async function open(page: Page, path: string) {
    await page.addInitScript(() => {
        if (sessionStorage.getItem("started")) return;
        localStorage.clear();
        localStorage.setItem("gridlingo.lang", '"en"');
        localStorage.setItem("gridlingo.theme", '"light"');
        sessionStorage.setItem("started", "1");
    });
    await page.goto(path);
}

const caption = (page: Page) => page.getByTestId("stage").getByText(/^Step \d+ of \d+/);

test("the library lists every protocol and filters them by device", async ({ page }) => {
    await open(page, "/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("How energy devices talk");
    const cards = page.locator("main li a");
    await expect(cards).toHaveCount(CATALOG.length);
    await page.getByRole("group", { name: "Show protocols for a device" }).getByRole("button", { name: "Wind turbine" }).click();
    await expect(cards).toHaveCount(CATALOG.filter((meta) => meta.devices.includes("turbine")).length);
});

test("search finds a protocol by its port", async ({ page }) => {
    await open(page, "/");
    await page.keyboard.press("Control+k");
    await page.getByRole("dialog").getByRole("combobox").fill("2404");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/p\/iec-104$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("IEC 60870-5-104");
});

test("search lists only what holds the words typed, and finds glossary terms", async ({ page }) => {
    await open(page, "/");
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("combobox").fill("2404");
    await expect(dialog.getByRole("option")).toHaveCount(1);
    await dialog.getByRole("combobox").fill("asdu");
    await expect(dialog.getByRole("option").first()).toContainText("Application service data unit");
    await dialog.getByRole("option").first().click();
    await expect(page).toHaveURL(/\/glossary\?q=ASDU$/);
    await expect(page.getByTestId("terms").locator("dt")).toHaveCount(1);
    await expect(page.getByTestId("terms")).toContainText("Used in");
});

test("search finds a message by its name, and opens the lesson on the step that sends it", async ({ page }) => {
    await open(page, "/");
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("combobox").fill("startdt con");
    await expect(dialog.getByRole("option").first()).toContainText("IEC 60870-5-104 · Step 2 of 6");
    await dialog.getByRole("option").first().click();
    await expect(page).toHaveURL(/\/p\/iec-104\?step=2$/);
    await expect(caption(page)).toHaveText(/^Step 2 of 6/);
    // From within the lesson, to another of its steps
    await page.keyboard.press("Control+k");
    await dialog.getByRole("combobox").fill("M_DP_TB_1");
    await dialog.getByRole("option", { name: /IEC 60870-5-104/ }).first().click();
    await expect(caption(page)).toHaveText(/^Step 6 of 6/);
});

test("the glossary lists every term, filters them, and leads to the lessons that use one", async ({ page }) => {
    await open(page, "/");
    await page.getByRole("banner").getByRole("link", { name: "Glossary" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Glossary" })).toBeVisible();
    const terms = page.getByTestId("terms").locator("dt");
    expect(await terms.count()).toBeGreaterThan(400);
    await page.getByRole("searchbox", { name: "Filter the terms" }).fill("remote terminal");
    await expect(terms).toHaveCount(1);
    await expect(terms).toContainText("RTU");
    await page.getByTestId("terms").getByRole("link").first().click();
    await expect(caption(page)).toHaveText(/^Step 1 of/);
});

test("a lesson moves step by step, with the buttons, the keys and on its own", async ({ page, isMobile }) => {
    await page.clock.install();
    await open(page, "/p/iec-104");
    await expect(caption(page)).toHaveText(/^Step 1 of 6/);
    await page.getByRole("button", { name: "Next step" }).click();
    await expect(caption(page)).toHaveText(/^Step 2 of 6/);
    if (!isMobile) {
        await page.locator("body").press("ArrowRight");
        await expect(caption(page)).toHaveText(/^Step 3 of 6/);
        await page.locator("body").press("ArrowLeft");
        await expect(caption(page)).toHaveText(/^Step 2 of 6/);
        await page.locator("body").press("End");
        await expect(caption(page)).toHaveText(/^Step 6 of 6/);
        await page.locator("body").press("Home");
        await expect(caption(page)).toHaveText(/^Step 1 of 6/);
        await page.locator("body").press("Space");
        await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
        await page.locator("body").press("Space");
        await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
        await page.locator("body").press("ArrowRight");
        await expect(caption(page)).toHaveText(/^Step 2 of 6/);
    }
    await page.getByRole("button", { name: "Play" }).click();
    await page.clock.runFor(2700);
    await expect(caption(page)).toHaveText(/^Step 3 of 6/);
    await page.getByRole("button", { name: "Pause" }).click();
    await page.getByRole("button", { name: "Start again" }).click();
    await expect(caption(page)).toHaveText(/^Step 1 of 6/);
});

test("the player's speed is the reader's choice, and is kept", async ({ page }) => {
    await page.clock.install();
    await open(page, "/p/iec-104");
    await page.getByRole("group", { name: "Speed" }).getByRole("button", { name: "2×" }).click();
    await page.getByRole("button", { name: "Play" }).click();
    // Twice as fast: a step every 1.3 s instead of 2.6 s
    await page.clock.runFor(1400);
    await expect(caption(page)).toHaveText(/^Step 2 of 6/);
    await page.getByRole("button", { name: "Pause" }).click();
    await page.goto("/p/mqtt");
    await expect(page.getByRole("group", { name: "Speed" }).getByRole("button", { name: "2×" })).toHaveAttribute("aria-pressed", "true");
});

test("the step is kept in the address: a link opens the lesson on it, and a reload stays there", async ({ page }) => {
    await open(page, "/p/iec-104?step=4");
    await expect(caption(page)).toHaveText(/^Step 4 of 6/);
    await page.getByRole("button", { name: "Next step" }).click();
    await expect(page).toHaveURL(/\/p\/iec-104\?step=5$/);
    await page.reload();
    await expect(caption(page)).toHaveText(/^Step 5 of 6/);
    await page.getByRole("button", { name: "Start again" }).click();
    await expect(page).toHaveURL(/\/p\/iec-104$/);
    // A step that does not exist opens the nearest one
    await open(page, "/p/iec-104?step=99");
    await expect(caption(page)).toHaveText(/^Step 6 of 6/);
});

test("with motion, a step's frames travel one after another, and playing shows how long until the next step", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await open(page, "/p/iec-104");
    await page.getByRole("button", { name: "Next step" }).click();
    const reply = page.getByRole("button", { name: /STARTDT con/ });
    // The answer joins the list only once the request has arrived, and the request moves on its way there
    await expect(reply).toHaveCount(0);
    const token = page.locator("[data-token]");
    const leaving = await token.getAttribute("transform");
    await expect(token).not.toHaveAttribute("transform", leaving!);
    await expect(reply).toHaveCount(1);
    await page.getByRole("button", { name: "Play" }).click();
    await expect(page.getByTestId("stage").locator("[aria-current=step] [data-progress]")).toBeVisible();
});

test("choosing a frame shows its bytes, and the sequence view lists the frames so far", async ({ page }) => {
    await open(page, "/p/iec-104");
    await page.getByTestId("stage").getByRole("button", { name: "Ask for everything" }).click();
    await page.getByRole("button", { name: /General interrogation: send me everything/ }).click();
    await expect(page.getByRole("heading", { name: "Bytes · C_IC_NA_1 · act" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Bytes" }).getByText("64", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Sequence" }).click();
    await expect(page.getByRole("tabpanel").getByRole("listitem")).toHaveCount(5);
});

test("the chosen view is kept for the next lesson", async ({ page }) => {
    await open(page, "/p/iec-61850-goose");
    await page.getByRole("tab", { name: "Single-line" }).click();
    await page.goto("/p/iec-104");
    await expect(page.getByRole("tab", { name: "Single-line" })).toHaveAttribute("aria-selected", "true");
    // No single-line diagram here: the site, and the choice is not lost
    await page.goto("/p/mqtt");
    await expect(page.getByRole("tab", { name: "Site" })).toHaveAttribute("aria-selected", "true");
    await page.goto("/p/dnp3");
    await expect(page.getByRole("tab", { name: "Single-line" })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("tab", { name: "Sequence" }).click();
    await page.goto("/p/mqtt");
    await expect(page.getByRole("tab", { name: "Sequence" })).toHaveAttribute("aria-selected", "true");
});

test("a lesson is fetched while the pointer is on its link, before the click", async ({ page, isMobile }) => {
    test.skip(isMobile, "a phone has no pointer to rest on a link");
    await open(page, "/");
    const fetched: string[] = [];
    page.on("request", (request) => fetched.push(request.url()));
    await page.getByRole("link", { name: /^DNP3/ }).first().hover();
    await expect.poll(() => fetched.filter((url) => /assets\/(Lesson|lesson|en)-/.test(url)).length).toBeGreaterThanOrEqual(3);
    const before = fetched.length;
    await page.getByRole("link", { name: /^DNP3/ }).first().click();
    await expect(caption(page)).toHaveText(/^Step 1 of/);
    expect(fetched.slice(before).filter((url) => url.endsWith(".js"))).toEqual([]);
});

test("a frame's bytes are copied as hex", async ({ page, context, isMobile }) => {
    test.skip(isMobile, "the clipboard is read back on a desktop");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, "/p/iec-104?step=2");
    // A frame told in words has nothing to copy
    await page.getByRole("button", { name: "Copy hex" }).click();
    await expect(page.getByTestId("frame").getByText("Copied")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^68 04 [0-9A-F]{2}( [0-9A-F]{2}){3}$/);
    await page.goto("/p/iec-104");
    await expect(page.getByTestId("frame")).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy hex" })).toHaveCount(0);
});

test("test yourself: the bytes' names are hidden until picked", async ({ page }) => {
    await open(page, "/p/iec-104?step=2");
    const panel = page.getByTestId("frame");
    await expect(panel.getByText("Start", { exact: true }).first()).toBeVisible();
    await panel.getByRole("button", { name: "Test yourself" }).click();
    await expect(panel).toContainText("0 of 3 shown");
    await expect(panel.getByText("Start", { exact: true })).toHaveCount(0);
    await panel.locator("ol li button").first().click();
    await expect(panel).toContainText("1 of 3 shown");
    await expect(panel.getByText("Start", { exact: true }).first()).toBeVisible();
    // It stays on for the next frame, hidden again
    await page.getByRole("button", { name: "Next step" }).click();
    await expect(panel).toContainText(/0 of \d+ shown/);
    await panel.getByRole("button", { name: "Test yourself" }).click();
    await expect(panel).not.toContainText("shown.");
});

test("a beginner finds plain words, and what an abbreviation means", async ({ page }) => {
    await open(page, "/p/iec-104");
    await page.getByRole("button", { name: "RTU", exact: true }).first().click();
    await expect(page.getByRole("dialog").getByText("Remote terminal unit")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    const plain = page.getByRole("tab", { name: "In plain words" });
    await plain.click();
    await expect(page.getByText(/like a guard checking in by radio/)).toBeVisible();
    await page.reload();
    await expect(plain).toHaveAttribute("aria-selected", "true");
});

test("the theme and the language are kept, and Arabic reads right to left", async ({ page }) => {
    await open(page, "/p/iec-104");
    const dark = page.getByRole("switch", { name: "Dark theme" });
    await expect(dark).not.toBeChecked();
    await dark.click();
    await expect(dark).toBeChecked();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByRole("combobox", { name: "Language" }).click();
    await page.getByRole("listbox").locator('[lang="ar"]').click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    // The step's text inside the stage's tabs reads right to left too, not only the page around it
    await expect(page.getByTestId("stage").locator("[aria-live=polite] p").nth(1)).toHaveCSS("direction", "rtl");
    // The language list opens from its top, even with a language far down it chosen
    await page.getByRole("combobox").first().click();
    await expect(page.getByRole("option").first()).toBeInViewport();
    await page.keyboard.press("Escape");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveClass(/dark/);
});

test("the protocol list beside a lesson narrows as you type", async ({ page, isMobile }) => {
    test.skip(isMobile, "the list stands beside the lesson on a desktop");
    await open(page, "/p/iec-104");
    const list = page.getByRole("navigation", { name: "Protocols" });
    await list.getByRole("searchbox", { name: "Filter protocols" }).fill("modbus tcp");
    await expect(list.getByRole("link", { name: "Modbus TCP", exact: true })).toBeVisible();
    await expect(list.getByRole("link", { name: "DNP3", exact: true })).toBeHidden();
    await list.getByRole("searchbox", { name: "Filter protocols" }).fill("no such protocol");
    await expect(list.getByText("Nothing found.")).toBeVisible();
});

test("an address with nothing behind it says so, and guesses what was meant", async ({ page }) => {
    await open(page, "/p/modbus");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nothing is connected at this address");
    await expect(page).toHaveTitle("Nothing is connected at this address · Gridlingo");
    await page.getByRole("main").getByRole("link", { name: "Modbus TCP", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Modbus TCP");
});

test("the comparison page sets up to four protocols side by side, and keeps the choice in the address", async ({ page }) => {
    await open(page, "/p/iec-101");
    await page.getByRole("link", { name: "See this trip in other protocols" }).click();
    await expect(page).toHaveURL(/\/compare\?p=iec-61850-goose,iec-104,iec-101,dnp3$/);
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText("One event, several protocols");
    await expect(page).toHaveTitle("One event, several protocols · Gridlingo");
    await expect(page.getByTestId("column-iec-101")).toContainText("68 10 10 68");
    // A fifth cannot join until one leaves
    const pick = page.getByRole("group", { name: "Compare up to 4" });
    await expect(pick.getByRole("button", { name: "Modbus TCP" })).toBeDisabled();
    await pick.getByRole("button", { name: "DNP3" }).click();
    await pick.getByRole("button", { name: "Modbus TCP" }).click();
    await expect(page).toHaveURL(/\?p=iec-61850-goose,iec-104,iec-101,modbus-tcp$/);
    await expect(page.getByTestId("column-modbus-tcp")).toContainText("00 05");
    await expect(page.getByTestId("column-dnp3")).toHaveCount(0);
    // Lighting up a meaning dims the rest, and says so where a frame has none
    await page.getByRole("button", { name: "Reason" }).click();
    await expect(page.getByTestId("column-modbus-tcp")).toContainText("This frame has none.");
    await page.reload();
    await expect(page.getByTestId("column-modbus-tcp")).toBeVisible();
    await page.getByRole("link", { name: "Gridlingo" }).first().click();
    await page.getByRole("link", { name: "One event, several protocols: compare them side by side" }).click();
    await expect(page).toHaveURL(/\/compare$/);
    await expect(page.getByTestId("column-dnp3")).toBeVisible();
});

test("the last step of a lesson offers the next lesson, and the one before", async ({ page }) => {
    await open(page, "/p/iec-104");
    await expect(page.getByTestId("next-lesson")).toHaveCount(0);
    await page.getByTestId("stage").locator("ol li button").last().click();
    const band = page.getByTestId("next-lesson");
    await expect(band).toContainText("Lesson finished · 1 of 48");
    await expect(band).toContainText("Next: IEC 60870-5-101");
    await expect(band.getByRole("link", { name: "Previous: NTP / SNTP" })).toBeVisible();
    await band.getByRole("link", { name: "Next lesson" }).click();
    await expect(page).toHaveURL(/\/p\/iec-101$/);
    await expect(caption(page)).toHaveText(/^Step 1 of/);
});

test("the library shows a returning reader their progress, the way back, and what is left", async ({ page }) => {
    await open(page, "/");
    await expect(page.getByTestId("progress")).toHaveCount(0);
    await page.goto("/p/iec-104");
    await page.getByTestId("stage").locator("ol li button").last().click();
    await page.goto("/p/dnp3?step=3");
    await expect(caption(page)).toHaveText(/^Step 3 of/);
    await page.goto("/");
    const strip = page.getByTestId("progress");
    await expect(strip).toContainText("Your progress: 1 of 48 lessons finished");
    await expect(strip).toContainText(/Last opened: DNP3, step 3 of \d/);
    await expect(page.getByRole("heading", { name: /Control center and RTU/ })).toContainText("1 of 6 finished");
    await page.getByRole("button", { name: "Not finished yet" }).click();
    await expect(page.locator("#main ul a")).toHaveCount(47);
    await strip.getByRole("link", { name: "Continue DNP3" }).click();
    await expect(caption(page)).toHaveText(/^Step 3 of/);
    await page.goto("/");
    await strip.getByRole("button", { name: "Start over" }).click();
    await strip.getByRole("button", { name: "Yes, clear it" }).click();
    await expect(strip).toHaveCount(0);
    await expect(page.locator("#main ul a")).toHaveCount(48);
});

test("the header leads to the comparison page from anywhere", async ({ page }) => {
    await open(page, "/p/mqtt");
    await page.getByRole("banner").getByRole("link", { name: "Compare" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "One event, several protocols" })).toBeVisible();
    await expect(page.getByRole("banner").getByRole("link", { name: "Compare" })).toHaveAttribute("aria-current", "page");
});

test("a first visit starts light, even on a device set to dark", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("on a phone the protocol list opens in a sheet", async ({ page, isMobile }) => {
    test.skip(!isMobile, "phones only");
    await open(page, "/p/iec-104");
    await page.getByRole("button", { name: "All protocols" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "DNP3", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("DNP3");
    await expect(page.getByRole("dialog")).toBeHidden();
});

test("the encoder turns a value into bytes and back", async ({ page }) => {
    await open(page, "/p/iec-104");
    await page.getByLabel("Value", { exact: true }).fill("1.5");
    await expect(page.getByLabel("Bytes (hex)")).toHaveValue("00 00 C0 3F");
    await page.getByLabel("Bytes (hex)").fill("71 3D 9A 40");
    await expect(page.getByLabel("Value", { exact: true })).toHaveValue("4.82");
});

test("the SCL explorer reads the reader's own file", async ({ page }) => {
    await open(page, "/p/iec-61850-goose");
    await page.locator('input[type="file"]').setInputFiles("src/lessons/iec-61850-mms/pv-inverter.cid");
    await expect(page.getByText("pv-inverter.cid", { exact: true })).toBeVisible();
    await page.getByPlaceholder("Find an IED, a logical node, a data object or a value").fill("TotW");
    await expect(page.getByRole("treeitem").filter({ hasText: "TotW" }).first()).toBeVisible();
});

for (const theme of ["light", "dark"] as const)
    test(`the home page and a lesson pass the accessibility checks (${theme})`, async ({ page }) => {
        await open(page, "/");
        await page.evaluate((value) => localStorage.setItem("gridlingo.theme", JSON.stringify(value)), theme);
        for (const path of ["/", "/p/iec-61850-goose", "/compare"]) {
            await page.goto(path);
            await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
            const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
            expect(results.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`)).toEqual([]);
        }
    });

test.describe("with no connection", () => {
    // Everywhere else the service worker is blocked, so that each test sees the network (playwright.config.ts)
    test.use({ serviceWorkers: "allow" });
    test("the site keeps itself in the browser, and lessons open offline", async ({ page, context }) => {
        test.setTimeout(120_000);
        await open(page, "/");
        await expect(page.getByTestId("offline")).toHaveText("Ready to use offline: every lesson in English", { timeout: 60_000 });
        await context.setOffline(true);
        // The browser reports each fetch that finds no network, though the copy kept answers in its place
        const failedFetch = /Failed to load resource: net::ERR_(FAILED|INTERNET_DISCONNECTED)/;
        page.on("console", () => (pageErrors = pageErrors.filter((text) => !failedFetch.test(text))));
        // A lesson never opened, by its own address: the home page's copy draws it
        await page.goto("/p/dnp3?step=2");
        await expect(caption(page)).toHaveText(/^Step 2 of/);
        await page.getByRole("banner").getByRole("link", { name: "Glossary" }).click();
        await expect(page.getByTestId("terms").locator("dt").first()).toBeVisible();
        await page.getByRole("link", { name: "Gridlingo" }).click();
        await expect(page.locator("#main ul a")).toHaveCount(48);
    });
});

test("every lesson opens and plays to its last step", async ({ page }) => {
    test.setTimeout(180_000);
    await open(page, "/");
    for (const meta of CATALOG) {
        await page.goto(`/p/${meta.id}`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(meta.name);
        await page.getByTestId("stage").locator("ol li button").last().click();
        await expect(page.getByTestId("frame").getByRole("heading")).toBeVisible();
    }
});
