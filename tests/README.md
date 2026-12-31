# ChatByKarnav browser tests

These tests use Playwright. They run against the public website and do not call Appwrite directly.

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

## Coverage

The suite checks:

- Main website, Beta, Admin Portal, and Avatar Studio return successful page responses.
- The child-account sign-up form exposes the expected username and parent/guardian email fields.
- The main entry page fits a small mobile viewport.
- Existing public sign-in and push-client tests.

The sign-up test only opens and inspects the form. It deliberately does not submit it or create a production account.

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

The authenticated test accepts either the signed-in app or the parent-verification screen as the expected result. It also checks that the synthetic `.invalid` address is not shown in the page.

Do not add credentials to GitHub Actions or commit them. Public CI runs only tests that do not need account credentials.

## Safety and limits

- Tests do not create accounts, send messages, edit profiles, make purchases, or change Appwrite data.
- Live account creation and authenticated feature tests need a disposable test identity and a parent/guardian-approved parent contact. Keep all credentials outside the repository.
- A passing public browser run checks the tested pages and UI paths; it does not prove that every backend, chat, moderation, or admin operation works.
