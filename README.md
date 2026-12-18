# World Chess Safari Web Extension

This repository contains the working World Chess Assistant web-extension bundle and a GitHub Actions workflow that packages it as a downloadable artifact.

Run **Actions → Build Safari Web Extension → Run workflow** to build it manually. A push to `main` also builds it automatically.

The generated ZIP is the Web Extension source bundle for Apple’s `xcrun safari-web-extension-converter`. Packaging an iPhone-installable Safari extension still requires macOS/Xcode and signing; iPhone Chrome does not support Chrome extensions.
