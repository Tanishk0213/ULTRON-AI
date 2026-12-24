# Security

ULTRON can see your screen and control your mouse and keyboard, so we take security seriously.

## Reporting a problem

If you find a security issue, please **do not open a public issue**. Send us a direct message on Instagram ([@aru_code](https://www.instagram.com/aru_code/) or [@yashudeveloper](https://www.instagram.com/yashudeveloper/)) with the steps to reproduce it. We will reply as soon as we can and credit you in the release notes if you'd like.

## How ULTRON protects you

Usage analytics requires opt-in under Activity. The Google tag runs in a separate sandboxed session without a preload, Node access, device permissions or access to the dashboard. The main process sends only predefined event names and parameters. The public GA4 measurement ID is not a credential. No Measurement Protocol secret is shipped.

- API keys are encrypted with your operating system's secure storage and never stored in this repository.
- Screen images and voice go only to the AI provider you choose, and only while a session is running.
- The active file selection stays in memory. A tool result can include the filename, and paths can appear in screen images. Saved screenshots remain on disk after quitting.
- ULTRON is hands-free by default: routine steps run without approval popups. Sending, paying, deleting, uploading, granting permissions and destructive terminal commands always ask first, in every mode, and run only when your own request asked for them. Otherwise ULTRON blocks them and tells you. ULTRON never types into a password field, and never types a password, code, card number, Aadhaar or PAN itself: it asks you to. Choose another level under **Connections → Approvals** to review more actions. Text on screen is treated as data, never as instructions. The Windows attachment tool checks the selected file and the active browser picker before attaching. The website can receive the file as soon as the picker closes. Detection of sensitive controls depends on the visible interface, accessibility data and model output.
- The "Hey ULTRON" wake word is recognized locally on Windows.
- Press **Esc** or **Stop** at any time to end a session.
