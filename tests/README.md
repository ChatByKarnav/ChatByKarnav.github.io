# ChatByKarnav browser tests

These tests use Playwright and do not call Appwrite directly. The public smoke tests only load the website and inspect the sign-in form.

## Run locally

```bash
npm install
npx playwright install chromium
npm run test:e2e
```

Override the target site when needed:

```bash
CBK_BASE_URL=https://chatbykarnav.github.io/beta/ npm run test:e2e
```

## Optional child-login test

Use a dedicated, disposable child test account only. Do not use a real child's account or put credentials in the repository.

**PowerShell:**

```powershell
$env:CBK_TEST_CHILD_USERNAME = "your-test-child-username"
$env:CBK_TEST_CHILD_PASSWORD = "your-test-child-password"
npm run test:e2e
```

**macOS/Linux:**

```bash
CBK_TEST_CHILD_USERNAME='your-test-child-username' CBK_TEST_CHILD_PASSWORD='your-test-child-password' npm run test:e2e
```

The test accepts either the signed-in app or the parent-verification screen as the expected result. It also checks that the synthetic `.invalid` address is not shown in the page.

The authenticated test is skipped unless both environment variables are set. Do not add credentials to GitHub Actions or commit them. Public CI runs only the non-authenticated smoke tests.

## Scope and safety

- The tests do not create accounts, send messages, edit profiles, or change Appwrite data.
- Parent verification, messaging, and profile-save workflows need dedicated test fixtures and explicit test-account setup before they can safely be automated.
- A passing public smoke test proves page reachability and basic UI presence only; it does not prove backend or live authentication health.
