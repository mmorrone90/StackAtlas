const { _electron } = require("playwright-core");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  assert = require("node:assert/strict");
(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-test-"));
  const sandboxFlags =
    process.platform === "linux" && process.env.CI ? ["--no-sandbox"] : [];
  const app = await _electron.launch({
    executablePath: process.env.BINARY,
    args: process.env.BINARY
      ? [...sandboxFlags, "--user-data-dir=" + root]
      : [...sandboxFlags, "--user-data-dir=" + root, "."],
  });
  try {
    const tab = await app.firstWindow();
    const hasSecureStore = await app.evaluate(
      ({ safeStorage }) =>
        safeStorage.isEncryptionAvailable() &&
        (process.platform !== "linux" ||
          !["basic_text", "unknown"].includes(
            safeStorage.getSelectedStorageBackend(),
          )),
    );
    tab.setDefaultTimeout(process.env.CI ? 10000 : 5000);
    tab.on("pageerror", (e) => console.log("PAGE ERROR", e));
    const click = (name) =>
      tab.getByText(name, { exact: true }).first().click();
    await tab.locator(".center").waitFor({ timeout: 10000 });
    // Verify skip link, top-level landmarks, alt="", and heading structure.
    const landmarkCheck = await tab.evaluate(() => {
      const skip = document.querySelector("a.skipLink");
      const topBar = document.querySelector("header.topBar");
      const nav = document.querySelector('nav[aria-label="Primary"]');
      const aside = document.querySelector('aside[aria-label="Projects and budget"]');
      const main = document.querySelector("main#main-content");
      const brandImg = document.querySelector(".brand img");
      const progressInBtn = document.querySelector("button progress");
      const rootPolite = document.querySelector('[data-live-region="polite"]');
      const rootAssertive = document.querySelector('[data-live-region="assertive"]');
      return {
        hasSkip: Boolean(skip && skip.getAttribute("href") === "#main-content"),
        hasTopBar: Boolean(topBar),
        hasNav: Boolean(nav),
        asideOutsideMain: Boolean(aside && main && !main.contains(aside)),
        brandAltEmpty: brandImg?.getAttribute("alt") === "",
        noProgressInButton: !progressInBtn,
        h1Count: document.querySelectorAll("h1").length,
        hasLiveRegions: Boolean(rootPolite && rootAssertive),
        activeNavCurrent: nav?.querySelector("button.active")?.getAttribute("aria-current"),
        activeProjectCurrent: aside?.querySelector("button.project.current")?.getAttribute("aria-current"),
        zoomResetLabel: document.querySelector('.zoom button[title="Reset zoom"]')?.getAttribute("aria-label"),
        sharedNodeSrOnly: Boolean(document.querySelector(".node.shared .sr-only")?.textContent?.includes("Shared service")),
        logoAriaHidden: document.querySelector(".node .logo")?.getAttribute("aria-hidden"),
      };
    });
    assert.equal(landmarkCheck.hasSkip, true);
    assert.equal(landmarkCheck.hasTopBar, true);
    assert.equal(landmarkCheck.hasNav, true);
    assert.equal(landmarkCheck.asideOutsideMain, true);
    assert.equal(landmarkCheck.brandAltEmpty, true);
    assert.equal(landmarkCheck.noProgressInButton, true);
    assert.equal(landmarkCheck.h1Count, 1);
    assert.equal(landmarkCheck.hasLiveRegions, true);
    assert.equal(landmarkCheck.activeNavCurrent, "page");
    assert.equal(landmarkCheck.activeProjectCurrent, "true");
    assert.equal(landmarkCheck.zoomResetLabel, "100%, reset zoom to 100%");
    assert.equal(landmarkCheck.sharedNodeSrOnly, true);
    assert.equal(landmarkCheck.logoAriaHidden, "true");

    const helpBtn = tab.locator("header.topBar").getByRole("button", { name: "How it works" });
    await helpBtn.click();
    await tab.locator("dialog").getByText("Import your projects").waitFor();
    await tab.locator("dialog").getByText(/100% local on your device/).waitFor();
    // Verify Dialog aria-labelledby and modal live regions.
    const dialogA11y = await tab.evaluate(() => {
      const dlg = document.querySelector("dialog");
      const lblId = dlg?.getAttribute("aria-labelledby");
      return {
        hasLabelledBy: Boolean(lblId && document.getElementById(lblId)?.textContent === "How StackAtlas works"),
        hasModalLiveRegions: Boolean(
          dlg?.querySelector('[data-live-region="polite"]') &&
          dlg?.querySelector('[data-live-region="assertive"]'),
        ),
      };
    });
    assert.equal(dialogA11y.hasLabelledBy, true);
    assert.equal(dialogA11y.hasModalLiveRegions, true);
    await tab.keyboard.press("Escape");
    // Verify focus restored to the top-bar help button after Escape.
    const focusedAfterHelp = await tab.evaluate(() => document.activeElement?.textContent?.trim());
    assert.equal(focusedAfterHelp, "How it works");
    if (process.env.PREVIEW)
      await tab.screenshot({ path: process.env.PREVIEW });
    // Verify sidebar project search filters and clears cleanly.
    const searchInput = tab.getByLabel("Search projects");
    await searchInput.fill("Bloom");
    assert.equal(await tab.locator("aside .project").count(), 1);
    await tab.getByLabel("Clear project search").click();
    assert.equal(await tab.locator("aside .project").count(), 4);
    // Verify focus returned to sidebar search input after clearing.
    const sideSearchFocused = await tab.evaluate(() => document.activeElement?.getAttribute("aria-label"));
    assert.equal(sideSearchFocused, "Search projects");
    await tab.locator(".node").filter({ hasText: "OpenAI" }).locator(".nodeAccount").waitFor();
    await tab.locator(".node").filter({ hasText: "OpenAI" }).click();
    await tab.getByText("Matching credential detected").waitFor();
    await tab.getByText("Orchestrated by account").waitFor();
    await tab.getByLabel("Service account").fill("ops@demo.example");
    await tab.locator("dialog .accountEditor").getByRole("button", { name: "Save", exact: true }).click();
    await tab.keyboard.press("Escape");
    await tab.locator(".node").filter({ hasText: "OpenAI" }).locator(".nodeAccount").getByText("ops@demo.example").waitFor();
    await click("Get started");
    await tab.locator("dialog").getByText("Create project").click();
    // Verify autocomplete="email" on Main email and autocomplete="off" on Project name, plus field-keyed validation.
    assert.equal(await tab.getByLabel("Project name").getAttribute("autocomplete"), "off");
    assert.equal(await tab.getByLabel("Main email (optional)").getAttribute("autocomplete"), "email");
    await click("Save project");
    assert.equal(await tab.getByLabel("Project name").getAttribute("aria-invalid"), "true");
    assert.ok(await tab.getByLabel("Project name").getAttribute("aria-describedby"));
    await tab.getByLabel("Project name").fill("Test App");
    await tab.getByLabel("Link service").selectOption("Vercel");
    await click("Save project");
    await tab.locator(".center").waitFor();
    await click("Add bill");
    assert.equal(await tab.getByLabel("Billing email").getAttribute("autocomplete"), "email");
    assert.equal(await tab.getByLabel("Amount").getAttribute("autocomplete"), "off");
    await tab.getByPlaceholder("Type a service name").fill("Vercel");
    await tab.getByLabel("Amount").fill("19");
    await click("Save bill");
    await tab.reload();
    await tab.getByText("$19.00 / mo", { exact: true }).waitFor();
    assert.ok((await tab.locator(".center").innerText()).includes("Test App"));

    const files = ["personal", "studio"].map((alias, index) => {
      const file = path.join(root, alias + ".eml");
      fs.writeFileSync(
        file,
        "From: billing@vercel.com\r\nTo: " +
          alias +
          "@example.com\r\nSubject: Invoice\r\nMessage-ID: <" +
          alias +
          "@test.local>\r\n\r\nPaid $" +
          (10 + index) +
          ".00",
      );
      return file;
    });
    await app.evaluate(({ dialog }, files) => {
      dialog.showOpenDialog = async () => ({ filePaths: files });
    }, files);
    await click("Connections");
    await tab.getByText("Automatic billing sync").waitFor();
    await tab.getByText("Connect your services", { exact: true }).waitFor();
    assert.equal(await tab.locator(".serviceCard").count(), 6);
    assert.equal(await tab.locator(".serviceCard .logo svg").count(), 6);
    await app.evaluate(({ shell }) => {
      global.__guideUrls = [];
      shell.openExternal = async (url) => {
        global.__guideUrls.push(url);
      };
    });
    await tab
      .locator(".serviceCard")
      .filter({ hasText: "Cloudflare" })
      .getByRole("button", { name: "Connect" })
      .click();
    await tab.locator("dialog").waitFor();
    assert.equal(await tab.getByLabel("Provider").inputValue(), "Cloudflare");
    assert.equal(await tab.getByLabel("Account email").getAttribute("autocomplete"), "email");
    assert.equal(await tab.getByLabel("Access token").getAttribute("autocomplete"), "off");
    if (hasSecureStore) {
      await tab
        .locator("dialog")
        .getByText("Save encrypted on this device for automatic hourly sync")
        .waitFor();
    }
    await tab
      .getByRole("button", { name: "Open Cloudflare tokens" })
      .click();
    assert.deepEqual(await app.evaluate(() => global.__guideUrls), [
      "https://dash.cloudflare.com/profile/api-tokens",
    ]);
    await tab.keyboard.press("Escape");
    if (process.env.CONNECTIONS)
      await tab.screenshot({ path: process.env.CONNECTIONS });
    if (process.env.CHECK_PROVIDER) {
      await app.evaluate(({ shell }) => {
        shell.openExternal = async (url) => {
          const dest = new URL(url);
          if (
            dest.hostname !== "accounts.google.com" ||
            dest.searchParams.get("access_type") !== "offline"
          )
            throw Error();
          const redirect = new URL(dest.searchParams.get("redirect_uri"));
          redirect.searchParams.set("state", dest.searchParams.get("state"));
          redirect.searchParams.set("error", "access_denied");
          await fetch(redirect);
        };
      });
      await tab.getByRole("button", { name: /Continue with Google/ }).click();
      await tab.getByText(/Access was denied or sign in was cancelled/i).waitFor();
    }
    if (process.env.TEST_ADDRESS) {
      const input = tab.getByPlaceholder("you@company.com");
      await input.fill(process.env.TEST_ADDRESS);
      await click("Find provider");
      await tab
        .getByText("Zoho Mail Europe", { exact: true })
        .waitFor({ timeout: 10000 });
      console.log("Detected Zoho Mail Europe in the desktop app");
      await input.fill("");
    }
    // Verify guided Gmail App Password flow and strict allowlisted guide URL.
    const gmailInput = tab.getByPlaceholder("you@company.com");
    await gmailInput.fill("builder@gmail.com");
    await click("Find provider");
    await tab.getByText("Google", { exact: true }).waitFor();
    assert.ok((await tab.locator(".resultBrand .logo svg").count()) >= 1);
    const appPwBtn = tab.getByRole("button", {
      name: /Scan with App Password|Scan Gmail with App Password \(free\)|Connect Gmail with App Password \(free\)/,
    });
    await appPwBtn.click();
    await tab.locator("dialog").waitFor();
    if (hasSecureStore) {
      await tab
        .locator("dialog")
        .getByText("Save encrypted on this device for automatic hourly sync")
        .waitFor();
    }
    assert.ok((await tab.locator(".guideBox .logo svg").count()) >= 1);
    assert.equal(await tab.getByLabel("Email source").inputValue(), "Gmail");
    assert.equal(
      await tab.locator("dialog").getByLabel("Email address").inputValue(),
      "builder@gmail.com",
    );
    assert.equal(
      await tab.locator("dialog").getByLabel("Email address").getAttribute("autocomplete"),
      "email",
    );
    assert.equal(
      await tab.locator("dialog").getByLabel("App password").getAttribute("autocomplete"),
      "off",
    );
    await app.evaluate(({ shell }) => {
      global.__guideUrls = [];
      shell.openExternal = async (url) => {
        global.__guideUrls.push(url);
      };
    });
    await tab
      .getByRole("button", { name: "Open Google App Passwords" })
      .click();
    const guideUrls = await app.evaluate(() => global.__guideUrls);
    assert.deepEqual(guideUrls, ["https://myaccount.google.com/apppasswords"]);
    await tab.keyboard.press("Escape");
    await gmailInput.fill("");

    // Verify connected service row + synced folder row + top-level Sync everything button.
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.webContents.send("services", {
        secure: true,
        accounts: [
          {
            id: "svc-test-cf",
            source: "Cloudflare",
            email: "ops@example.com",
            authType: "token",
            last: Date.now(),
            lastCount: 2,
            needsInstall: false,
            paused: false,
            issue: null,
            skipped: 0,
            running: false,
          },
          {
            id: "svc-test-folder",
            source: "Project folder",
            email: "",
            authType: "folder",
            folderPath: "/Users/demo/Projects/Apps",
            label: "Apps",
            last: Date.now(),
            lastCount: 3,
            needsInstall: false,
            paused: false,
            issue: null,
            skipped: 0,
            running: false,
          },
        ],
      });
    });
    await tab.getByRole("button", { name: "Sync everything" }).waitFor();
    await tab.locator(".githubPanel").getByRole("button", { name: "Sync all" }).waitFor();
    const svcRow = tab.locator(".githubPanel .mailrow").filter({ hasText: "Cloudflare" });
    await svcRow.getByRole("button", { name: "Sync now" }).waitFor();
    await svcRow.getByRole("button", { name: "Pause" }).waitFor();
    await svcRow.getByRole("button", { name: "Disconnect" }).waitFor();
    const folderRow = tab.locator(".foldersPanel .mailrow").filter({ hasText: "Apps" });
    await folderRow.getByRole("button", { name: "Sync now" }).waitFor();
    await folderRow.getByRole("button", { name: "Pause" }).waitFor();
    await folderRow.getByRole("button", { name: "Disconnect" }).waitFor();
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.webContents.send("services", { secure: true, accounts: [] });
    });

    await click("Scan email");
    await click("Choose files");
    await tab.getByText("All inboxes").waitFor();
    assert.equal(await tab.locator(".content .row").count(), 3);
    await tab.locator(".content .row").first().click();
    await tab.getByText("Service match", { exact: true }).waitFor();
    await tab.getByRole("checkbox").check();
    await tab.getByLabel("How often?").selectOption("month");
    await click("Save bill");
    await tab
      .locator(".chips button")
      .filter({ hasText: "personal@example.com" })
      .click();
    assert.equal(await tab.locator(".content .row").count(), 1);
    await click("Map");
    await tab.getByText("$29.00 / mo", { exact: true }).waitFor();
    const activities = [
      "Welcome to OpenAI",
      "Your Claude free trial ends soon",
      "Your monthly subscription receipt",
      "API credits purchased",
    ];
    const more = activities.map((subject, i) => {
      const f = path.join(root, "activity" + i + ".eml");
      const domain = i === 1 ? "anthropic.com" : "openai.com";
      fs.writeFileSync(
        f,
        "From: help@" +
          domain +
          "\r\nTo: demo@example.com\r\nSubject: " +
          subject +
          "\r\nMessage-ID: <demo" +
          i +
          "@example.com>\r\n\r\n$20",
      );
      return f;
    });
    await app.evaluate(({ dialog }, more) => {
      dialog.showOpenDialog = async () => ({ filePaths: more });
    }, more);
    await click("Connections");
    await click("Scan email");
    await click("Choose files");
    await tab.getByText("Free trial · 1").waitFor();
    if (process.env.ACTIVITY)
      await tab.screenshot({ path: process.env.ACTIVITY });
    await click("Free trial · 1");
    await tab.locator(".content .row").first().click();
    await click("Save activity");
    await click("Map");
    await tab.getByText("$29.00 / mo", { exact: true }).waitFor();

    // Test reclassification of a trial into a paid subscription and back to notice.
    await tab.locator("nav button").filter({ hasText: "Bills" }).click();
    await tab.getByText("Free trial · 1").click();
    await tab.locator(".content .row").first().click();
    await tab.getByLabel("Activity type").selectOption("subscription");
    await tab.getByLabel("Amount").fill("20");
    await tab.getByLabel("How often?").selectOption("month");
    await click("Save bill");
    await click("Map");
    await tab.locator(".budget strong").getByText("$49.00", { exact: true }).waitFor();
    await tab.locator("nav button").filter({ hasText: "Bills" }).click();
    await tab.locator(".content .row").filter({ hasText: "Anthropic" }).first().click();
    await tab.getByLabel("Activity type").selectOption("notice");
    await click("Save activity");
    await click("Map");
    await tab.locator(".budget strong").getByText("$29.00", { exact: true }).waitFor();

    // Test custom service mapping, icon picker, and merging duplicate projects.
    await click("Edit project");
    await tab.getByLabel("Icon rocket").click();
    assert.equal(await tab.getByLabel("Icon rocket").getAttribute("aria-pressed"), "true");
    await tab.getByLabel("Royal blue").click();
    assert.equal(await tab.getByLabel("Royal blue").getAttribute("aria-pressed"), "true");
    // Verify Enter key in custom service adds service without closing dialog and keeps focus.
    const customInput = tab.getByPlaceholder("Add another service");
    await customInput.fill("Datadog");
    await customInput.press("Enter");
    assert.equal(await tab.locator("dialog").isVisible(), true);
    await tab.locator("dialog .chips").getByRole("button", { name: "Remove Datadog" }).waitFor();
    await customInput.fill("CustomTool");
    await tab.locator("dialog").getByRole("button", { name: "Add", exact: true }).click();
    await tab.locator("dialog .chips").getByRole("button", { name: "Remove CustomTool" }).waitFor();
    await click("Save project");
    await click("Projects");
    await tab.locator(".content").getByRole("button", { name: "New project", exact: true }).click();
    await tab.getByLabel("Project name").fill("test app");
    await tab.getByLabel("Link service").selectOption("Stripe");
    await click("Save project");
    await click("Projects");
    await tab.getByText("Possible duplicate projects found").waitFor();
    await tab.getByRole("button", { name: "Merge duplicates" }).click();
    await tab.getByRole("button", { name: "Merge projects" }).click();
    await click("Projects");
    assert.equal(await tab.locator(".content .row").count(), 1);

    // Test renewal grouping toggle on Bills.
    await tab.locator("nav button").filter({ hasText: "Bills" }).click();
    await tab.getByRole("button", { name: /Group renewals/ }).click();
    await tab.locator(".renewalGroup").first().waitFor();
    await tab.getByRole("button", { name: /Group renewals/ }).click();

    // Test privacy controls (clear scan history).
    await tab.getByRole("button", { name: /Stored on this device/ }).click();
    await tab.getByText(/Stored locally:/).waitFor();
    await tab.getByText("Clear scan history", { exact: true }).click();
    await tab.locator(".notice").getByText("Cleared scan history.").waitFor();
    await tab
      .locator('dialog [data-live-region="polite"]')
      .getByText("Cleared scan history.")
      .waitFor();
    await tab.keyboard.press("Escape");

    // Test responsive reflow at 320px width (no horizontal page overflow).
    await tab.setViewportSize({ width: 320, height: 640 });
    await tab.waitForTimeout(100);
    const reflow320 = await tab.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      navButtons: Array.from(document.querySelectorAll("header.topBar button")).map((b) => {
        const r = b.getBoundingClientRect();
        return { text: b.textContent.trim(), right: r.right };
      }),
    }));
    assert.ok(
      reflow320.scrollWidth <= reflow320.innerWidth,
      `Expected no horizontal overflow at 320px, got ${reflow320.scrollWidth} > ${reflow320.innerWidth}`,
    );
    for (const btn of reflow320.navButtons) {
      assert.ok(
        btn.right <= reflow320.innerWidth + 1,
        `Top bar button "${btn.text}" clipped at 320px (right=${btn.right})`,
      );
    }
    await tab.setViewportSize({ width: 1280, height: 800 });

    console.log(
      "Desktop test passed, including activity review, reclassification, merge, grouping, privacy controls, and WCAG 2.2 AA checks",
    );
  } finally {
    await app.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
