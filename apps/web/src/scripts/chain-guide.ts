// Editorial inputs for a disposable review workspace. The site reads only
// OpenHeard collections and articles. Never import this file in a route.
import type { HelpIcon } from "../lib/help";

export const topics = [
  ["getting-started", "Getting started", "Choose a version and set up your first vault.", "devices"],
  ["vault-access", "Unlock and recover", "Get back into a vault or restore a backup.", "vault"],
  ["organize", "Organize your library", "Find, sort and recover saved logins.", "groups"],
  ["transfer", "Import and sync", "Move passwords without losing the original.", "sync"],
  ["filling", "AutoFill and codes", "Check a sign-in page and find the right account.", "key"],
  ["getting-help", "Troubleshooting", "Check compatibility or get help privately.", "recovery"],
] as const satisfies readonly (readonly [string, string, string, HelpIcon])[];

export type Guide = {
  topic: typeof topics[number][0];
  slug: string;
  title: string;
  excerpt: string;
  applies: string;
  checked: string;
  body: string;
};

// The baseline covers the whole guide. Individual articles can be checked
// against a newer release without changing the dates on unreviewed steps.
export const reviewedCliVersion = "0.5.0-beta.2";
const terminal = `Mac · Chain terminal ${reviewedCliVersion} · KeePass`;
const release = `Mac · Chain ${reviewedCliVersion}`;
const devices = "Mac, iPhone, iPad, Windows and browsers · App availability";

export const guides: Guide[] = [
  {
    topic: "getting-started", slug: "app-availability", title: "Which version of Chain can I use?",
    excerpt: "Check the Mac, iPhone, iPad and Windows requirements before you install anything.",
    applies: devices, checked: "2027-01-02",
    body: `## Mac

[Download Chain for Mac](https://chainpasswords.com/downloads) if you have an Apple silicon Mac running macOS 26 or later. Open the ZIP in Finder, drag Chain to Applications and open it from there.

Keep a separate backup of your original vaults. Build 36 lets you edit through 30 January 2027 UTC. After that, you can still read, copy, export and use existing AutoFill entries. Report problems in Help → Support.

The separate [Mac CLI beta](/help/install-chain) runs on Apple silicon with macOS 15 or later.

## iPhone and iPad

You need iOS 26 or iPadOS 26 or later. [Request early access](https://chainpasswords.com/beta) for iPhone or iPad. Selected testers receive a TestFlight invitation by email.

## Windows

The [Windows x64 ZIP](https://github.com/polyphonic/chain/releases/tag/v0.5.0-beta.3) includes the CLI, terminal interface and MCP server. Extract the entire ZIP and keep **chain.exe** and **opentui.dll** together. The Windows desktop app is still in development.

## Browsers

The [browser extensions](/help/autofill) for Chrome, Brave, Firefox and Microsoft Edge require the Mac app. Installing the CLI alone won’t connect a browser.`,
  },
  {
    topic: "getting-started", slug: "choose-vault", title: "Choose between KeePass and Apple Keychain",
    excerpt: "Decide where to keep passwords and what you’ll need if you lose your Mac.",
    applies: release, checked: "2026-12-29",
    body: `## If you already have a KeePass file

Keep using your encrypted **.kdbx** file. You can [open a copy](/help/set-up-vault) in Chain and check it in another compatible app. This is also the option to choose if you want to move a vault between operating systems.

You’re responsible for keeping the file, its master password and any key file. Back them up separately. A copy of the database alone may be useless if you lose the key file.

## If you use Apple devices

A Chain vault in Apple Keychain uses your Apple device to verify you. Keep access to your Apple Account and trusted devices. Turn on iCloud Keychain on the Macs you want to use, and [check that the items arrived](/help/sync-vault). Device-only items need a separate backup.

## Before you move anything

Make a [backup](/help/restore-backup). Try a fictional entry first. Check that you can reopen it, read a note and access any attached file on the destination. Check the [Mac guide](https://chainpass.dev/docs/guide/mac) if the same vault appears under different names.`,
  },
  {
    topic: "getting-started", slug: "set-up-vault", title: "Create or open a KeePass vault",
    excerpt: "Set up a new encrypted file or open a .kdbx file you already have on your Mac.",
    applies: terminal, checked: "2026-12-29",
    body: `A vault holds your logins. If you already use KeePass, start with a backup of your file. You can open it directly without exporting passwords to a spreadsheet.

## Open an existing file

1. Make a dated copy of the original. Check that your sync service has downloaded the whole file.
2. In [Chain’s Mac terminal](/help/install-chain), open Vault Manager. Choose **Add vault → Open a KeePass file**.
3. Select the copy and enter its master password. If it needs a key file, select the original key file too.
4. Find a familiar entry and check any attachments before editing. If the file won’t open, check [KeePass compatibility](/help/keepass-compatibility).

## Start from scratch

1. In Vault Manager choose **Create in iCloud Drive**. Confirm the location and choose a new name, such as **Orchard.kdbx**.
2. Choose a long, unique master password. Keep a separate copy somewhere safe that you can reach without unlocking this vault.
3. Open the vault, press **F2** or **Control-P** and choose **Add login**. Try a fictional entry such as Orchard Library at **library.example**.
4. Reopen the file and find the test entry. Next, [save a backup](/help/restore-backup) before moving real passwords.

The [terminal guide](https://chainpass.dev/docs/tui/keepass) covers file paths, keyboard shortcuts and vault tools.`,
  },
  {
    topic: "getting-started", slug: "install-chain", title: "Install the Chain CLI on Mac",
    excerpt: "Check your Mac, choose Homebrew or npm and confirm the version that opens in Terminal.",
    applies: "Mac · Chain 0.5.0-beta.3", checked: "2027-01-01",
    body: `## Check your Mac

Choose **Apple menu → About This Mac**. The signed CLI beta requires Apple silicon and macOS 15 or later. For the graphical Mac app or a phone invitation, see [app availability](/help/app-availability).

## Install once

1. Open the [Mac installation guide](https://chainpass.dev/docs/guide). Choose Homebrew or npm. Homebrew works without Node.js. For npm, use arm64 Node.js 22 or later.
2. Follow that method’s instructions in Terminal. Run \`chain --version\` and compare it with the [changelog](/changelog).
3. Try \`chain tui --demo\` with sample logins. Press **q** in the library to quit. Run \`chain tui\` when you’re ready to [create or open a vault](/help/set-up-vault).

## If the version looks wrong

Run \`type -a chain\` to check which copy your shell finds. The older npm packages numbered 0.4.2 and 1.0.0 belong to another project. Confirm the repository is **polyphonic/chain** before opening a vault.

For commands, see the [CLI reference](https://chainpass.dev/docs/cli). For connecting an agent and reviewing its access, follow the [MCP guide](https://chainpass.dev/docs/mcp).`,
  },
  {
    topic: "vault-access", slug: "unlock-vault", title: "Unlock a vault with a password or Touch ID",
    excerpt: "Find the right KeePass file, supply a required key file and understand when Touch ID expires.",
    applies: terminal, checked: "2026-12-29",
    body: `## Check the file first

1. Open Vault Manager and check the folder as well as the filename. A backup may still use an earlier password.
2. Enter the master password at the private prompt. At the default vault’s password prompt, press **F3** to add a required key file.
3. If you’re offered Touch ID, decide whether to use it for this session. You’ll still need any key file. Leaving the vault ends this Touch ID session.

## If the password fails

Check Caps Lock and your keyboard language. If you changed the password or key file, match the credentials to the date of the copy. Renaming another file to match the key file won’t work.

If the file moved, choose **Settings → Vaults → Locate a moved file**. If you no longer have the password, [check your recovery options](/help/forgot-password) before changing anything.`,
  },
  {
    topic: "vault-access", slug: "forgot-password", title: "I forgot my master password",
    excerpt: "What to do if you lost a KeePass password, key file or device and still have access somewhere else.",
    applies: "KeePass KDBX 4.0 and 4.1 · All devices", checked: "2026-12-29",
    body: `Chain Support can’t reset a KeePass master password. A sign-in to this support site won’t unlock your file.

## If you still have access

Keep the working device and original file. Avoid reinstalling the app or erasing that device. Check your separately stored recovery information. If a service still lets you sign in, make sure you have a working recovery method there before you sign out.

## If you have a backup

Make a copy of the backup. Try the password and any key file that were in use when that backup was made. An older backup might open with an earlier password. [Restore to a new location](/help/restore-backup) so you can compare versions.

## If every copy is locked

Without the required unlock factors, you can’t recover the contents of that copy. Start with the official recovery pages for your email and other essential accounts. Keep old copies in case you find the missing password or key file.

> Never send support a vault, password, key file, one-time code or recovery code.`,
  },
  {
    topic: "vault-access", slug: "restore-backup", title: "Back up a vault and restore a copy",
    excerpt: "Save an encrypted backup before a change and check the restored file without overwriting your current one.",
    applies: release, checked: "2026-12-29",
    body: `## KeePass files

1. Finish edits and close the file in other apps. In the open vault’s terminal tools (**F2**), choose **Save encrypted backup**. Use a new filename.
2. Keep a copy off the device. Store the password and any required key file separately. Reopen a copy to verify that they work.
3. To recover a version, choose **Settings → Import → Restore an encrypted copy** in Vault Manager. Pick the backup and an unused destination.
4. Check recent changes, attachments and a few logins before choosing which file to keep. An old backup can still contain deleted items.

## Apple Keychain vaults

An encrypted Keychain export uses its own recovery password. Check the destination vault and revoke its existing agent permissions, including any that have expired. Preview the restore. Agent permissions and activity history aren’t part of the archive. If the preview reports a conflict, keep both sources and stop before applying changes.

Use the [backup and restore instructions](https://chainpass.dev/docs/guide/recovery) for archive commands and local version history. If two devices changed the same file, [compare the copies](/help/sync-conflict) first.`,
  },
  {
    topic: "organize", slug: "save-login", title: "Save a login or change a password",
    excerpt: "Check the website and username, update a saved password and test that it works.",
    applies: terminal, checked: "2026-12-29",
    body: `## Save an existing login

1. Check the open vault and search for the website first. You might already have a login saved under a different name.
2. Press **F2** and choose **Add login**. Give it a name you’ll recognize, such as **Orchard Library**. Enter the website, username and password at the prompts.
3. Check the details, save and reopen the vault. Use **Search metadata** to find the entry by name.

## Change the password on a website

Keep your current session open. Visit the service from a trusted bookmark, then open its password settings. Check that you can recover the account before starting.

When the service accepts your new password, update the matching entry in Chain with **Change entry password**. Editing the saved login alone won’t change the password on the website. Test the new login in a private window before you close the original session.

If you see two similar entries, check their websites and usernames before [removing one](/help/archive-or-delete).`,
  },
  {
    topic: "organize", slug: "groups-and-tags", title: "Organize logins with Groups and Tags",
    excerpt: "Put a login in a KeePass Group and find it again by a tag, website or username.",
    applies: terminal, checked: "2026-12-29",
    body: `A login belongs to one Group. Tags help you find it across Groups. For example, keep **Orchard Rail** in the **Travel** Group and add **work** and **receipts** as tags.

## Create a Group

1. Open the KeePass file and press **F2** or **Control-P** to open the vault tools. In 0.5.0-beta.2, the option for managing Groups is between **Search metadata** and **Edit tags**.
2. Choose the first action to create a Group. Select a parent, then enter **Travel**.
3. Open the same menu again. Choose the move action, pick **Orchard Rail** and select **Travel**. Check the destination before confirming.

You can delete a Group once it’s empty. You can’t delete the root Group.

## Add or search for tags

Choose **Edit tags** in the vault tools and select the entry. Check the existing tags before saving the changed list. Reopen the vault and search for **receipts** using **Search metadata**. You can also search by title, username or domain.

For a short list of everyday accounts, use [Favorites](/help/favorites). See the [KeePass tools](https://chainpass.dev/docs/tui/keepass) for more actions.`,
  },
  {
    topic: "organize", slug: "favorites", title: "Add or remove Favorites",
    excerpt: "Keep frequently used logins close at hand without moving them out of their Group.",
    applies: terminal, checked: "2026-12-29",
    body: `## Pin a login

Open the vault, press **F2** and choose **Favorite**. Check the title and username before confirming. For example, you might have separate work and personal logins for **orchard.example**.

## Find a favorite

Press **2** or **f** in the library. Press **1** to return to all items. If the list is empty, check the open vault and look for the login by its website.

## Remove the shortcut

Choose **Remove favorite** in the vault tools. The login stays in its [Group](/help/groups-and-tags). If you deleted the entry itself, check the [Recycle Bin](/help/recycle-bin).`,
  },
  {
    topic: "organize", slug: "archive-or-delete", title: "Archive or delete a login?",
    excerpt: "Decide what to keep when a login is out of use and where to look if an entry disappears.",
    applies: "KeePass files · Across apps", checked: "2026-12-29",
    body: `## Keep an old login

If you might need an old account number or a note later, keep the entry. For example, you may need the login for **Orchard Rail** to download a receipt after a trip. Removing it from [Favorites](/help/favorites) keeps it in the vault.

Some KeePass apps have an **Archive** for inactive entries. Check that app’s Archive before assuming a missing entry was deleted. Naming a Group “Archive” yourself won’t necessarily prevent filling or sharing.

## Remove a login

First close the account or change the password on the service if you need to stop access. Deleting the saved login alone won’t do that. Make a backup and check the deletion prompt. Some databases have the Recycle Bin turned off.

If the entry went into the [Recycle Bin](/help/recycle-bin), restore it there. If it was permanently deleted, look for a [backup](/help/restore-backup) from before the deletion.`,
  },
  {
    topic: "organize", slug: "recycle-bin", title: "Recover a login from the Recycle Bin",
    excerpt: "Look in Trash for a deleted KeePass entry and restore it before you consider a backup.",
    applies: terminal, checked: "2026-12-29",
    body: `## Find a deleted entry

Open the vault where you deleted the item. Press **3** or **T** in the library to see the Recycle Bin. In the 0.5.0-beta.2 terminal, this view is labeled **Trash**. Check the title and account carefully if several entries look alike.

## Restore the login

Press **F2** and choose **Restore trashed item**. Select the matching entry and confirm. Return to all items with **1**, then search for it. Restoring a saved password doesn’t change the password on the website.

## If the entry is gone

**Purge trashed item** removes the selected entry permanently from this file. Check a [separate backup](/help/restore-backup) for an older copy. Keep your current vault intact while you check.`,
  },
  {
    topic: "transfer", slug: "import-passwords", title: "Import passwords from a CSV file",
    excerpt: "Preview logins from another password manager, check for duplicates and protect the readable export.",
    applies: terminal, checked: "2026-12-29",
    body: `> Anyone who can read a password CSV can see the logins. Keep it out of shared folders, email, spreadsheets online and support reports.

## Before exporting

If your source is already a KeePass file, [open a copy directly](/help/set-up-vault). Otherwise, save an encrypted backup of the destination. Check how your old app handles attachments, passkeys and verification codes. A login CSV may leave them behind.

## Preview and verify

1. Use your old password manager’s export option. Save the CSV in a private local folder.
2. Open the destination KeePass vault. Press **F2**, choose **Import CSV** and select the export.
3. Check the preview against your original count. Resolve unexpected or skipped rows before applying the import. If you’re unsure, stop and test with a fictional login.
4. Reopen the destination and verify a username, website and password from each type of account. Check the first import before repeating it to avoid duplicates.

Remove the readable export and check Trash and synced copies when you’re finished. Keep the original password manager until you’ve checked sign-in and recovery. See [import formats and preview details](https://chainpass.dev/docs/guide/keepass#preview-an-import-or-merge).`,
  },
  {
    topic: "transfer", slug: "sync-vault", title: "Sync a vault or move to another Mac",
    excerpt: "Tell iCloud Drive and iCloud Keychain apart and verify that a change reached the other device.",
    applies: release, checked: "2026-12-29",
    body: `## For a KeePass file

1. Locate your **.kdbx** file. A file in a local folder stays there unless you transfer it. If you use iCloud Drive, confirm the account, folder and filename on both Macs.
2. Finish editing on the first Mac. In the vault tools choose **Check cloud upload**. Wait for the file to download on the other Mac.
3. [Open the same file](/help/set-up-vault) on the second Mac. Bring any key file separately. Look for a recent change, such as a fictional entry called **Orchard test**. Confirm it arrived before editing there.

## For an Apple Keychain vault

Turn on iCloud Keychain on both Macs with the same Apple Account. In Vault Manager choose **Settings → Vaults → Refresh Apple vaults**. Check the items and attachments you need before retiring the old Mac. Device-only data needs separate attention.

## If the devices disagree

A local save can finish before another device receives it. Stop editing and [preserve conflicting copies](/help/sync-conflict). Keep a [backup](/help/restore-backup) outside the synced folder because deletions can sync too.`,
  },
  {
    topic: "transfer", slug: "sync-conflict", title: "Two copies of my vault don’t match",
    excerpt: "Protect both KeePass files when changes are missing or your sync provider creates a conflict copy.",
    applies: terminal, checked: "2026-12-29",
    body: `## Keep both versions

Pause edits on every device. Let each file finish downloading. Save separate encrypted copies in a private location outside the sync folder. Give them distinct names, such as **Orchard-laptop.kdbx** and **Orchard-desktop.kdbx**. Keep the last shared backup as well.

## Compare the changes

Open the vault tools with **F2** and choose **Compare backup or conflict copy**. Check which logins changed on each device. The newest file can still be missing an edit from the other device.

## Choose the next step

If one copy has everything, verify it on both devices before resuming edits. If both have changes, follow the [merge preview instructions](https://chainpass.dev/docs/guide/keepass#preview-an-import-or-merge). A three-way merge needs the last common backup. If the preview flags conflicting changes, keep both versions and [ask for help](/contact) without sending the files.`,
  },
  {
    topic: "filling", slug: "autofill", title: "AutoFill and browser extensions",
    excerpt: "Check why Chain doesn’t appear in Safari, another browser or a sign-in field.",
    applies: devices, checked: "2027-01-02",
    body: `## Mac, iPhone and iPad

System AutoFill uses a password provider installed with the app. [Download Chain for Mac](https://chainpasswords.com/downloads) or request [iOS Early Access](https://chainpasswords.com/beta) for iPhone or iPad. Installing the Mac CLI alone won’t add Chain to AutoFill.

## Browser extensions on Mac

Install Chain from the [Chrome Web Store](https://chromewebstore.google.com/detail/coaodopkpngdkigodniobnjpjdgobppa) for Chrome or Brave, [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/chain/) for Firefox or [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/chain-%E2%80%93-password-manager/lpdfjecnpapmlldhbhfhjmjoknkonnib) for Edge. The extensions require the [Mac app](/help/app-availability).

Open Chain from Applications. Go to **Settings → AutoFill → Choose Browser**, select your browser and confirm the folder. Restart your browser, then choose **Fill Login** in the extension. Inline suggestions are optional.

Browser access can stay active after the library locks. Choose **Lock Browser AutoFill** to end it. [What the extension shares](https://chainpasswords.com/privacy#extension) explains which details reach a website.

## If the wrong account appears

Check the address bar first. **library.example** and **accounts.library.example** are different hosts. Open the service from a trusted bookmark and confirm the account and saved website. Don’t fill a password on an unexpected domain.

If you need help, send the browser name, operating system and app version in a [private report](/help/report-a-problem). Use a fictional address for the example.`,
  },
  {
    topic: "filling", slug: "verification-codes", title: "A verification code isn’t working",
    excerpt: "Check an expiring one-time password, find the right account and avoid using a recovery code twice.",
    applies: terminal, checked: "2026-12-29",
    body: `## Check a rotating code

Confirm the website and username, then choose **Show code** from the vault tools. If only a few seconds remain, wait for a fresh code. Check that your Mac sets its date and time automatically. A clock that’s out of sync can make every code fail.

## If you changed phones

Check whether your old authenticator still works. A password import doesn’t guarantee that the authenticator setup came with it. Use the service’s security settings to enroll a replacement before retiring the old device.

## Use a recovery code once

Recovery codes come from the service you’re signing into. If you stored its list in Chain, choose **Consume recovery code** for the matching account. Treat that code as used. If you have no usable codes, follow the service’s recovery process.

Keep setup QR codes and recovery lists private. See [terminal code tools](https://chainpass.dev/docs/cli/codes).`,
  },
  {
    topic: "getting-help", slug: "keepass-compatibility", title: "KeePass compatibility and version changes",
    excerpt: "Check KDBX versions, attachment limits and what to test before switching password managers.",
    applies: release, checked: "2026-12-29",
    body: `## Check the database format

Chain’s Mac terminal opens **KDBX 4.0 and 4.1**. A .kdbx filename alone won’t tell you the format. For an older database, keep the original and save a version 4 copy in a compatible editor. Changing the filename won’t convert it.

## Before you switch

Open a backup in the other app. Check Groups, Tags, custom fields, codes and attachments. Save one fictional change, close the file and reopen it in both apps. Keep the old app and original file if anything disappears or changes meaning.

## What changed for attachments

The Mac CLI’s KeePass limit for separate file items was **8 KiB** in build 14. Starting with build 15, a file or key can be up to **16 MiB**. The encrypted database and expanded contents must each fit within **128 MiB**, including history. These are KeePass limits. Apple Keychain uses different storage.

If an import fails, check the exact build and file size before retrying. See [KeePass limits](https://chainpass.dev/docs/guide/keepass) and the [version history](https://chainpass.dev/docs/guide/releases).`,
  },
  {
    topic: "getting-help", slug: "report-a-problem", title: "Report a problem privately",
    excerpt: "Send a useful error report without sharing your passwords, vault or recovery information.",
    applies: "All devices · Chain Support", checked: "2026-12-29",
    body: `## Before you send

Write down the device, operating system, Chain version and what happened. If the problem involves a browser, include its name and version. Use a fictional example: “I searched for Orchard Library after reopening the vault. I expected one result and saw two.”

## Contact support

Open [Contact support](/contact) and choose **Report privately**. You don’t need a support account. Put your email in the reply field and keep the report reference for follow-up.

Leave out passwords, sign-in links, QR codes, vault files and screenshots containing personal details. Use the private form for suspected security issues. Keep those details off the public feedback board.`,
  },
  {
    topic: "getting-help", slug: "suggest-an-improvement", title: "Post a bug or suggest a change",
    excerpt: "Search public feedback, vote on an existing idea and follow its progress on the roadmap.",
    applies: "All devices · Chain Support", checked: "2026-12-29",
    body: `## Check for an existing post

Search [Feedback](/feedback) for the task. Sign in to vote or leave an example on a matching post. If you can’t find one, choose **New post** and explain what you wanted to do.

Approved posts are public. Your name and picture may appear with a post. Use fictional examples. For an account problem or anything sensitive, [send a private report](/help/report-a-problem).

## Follow a suggestion

Check the [roadmap](/roadmap) for planned work. A plan has no guaranteed date. The [changelog](/changelog) lists published releases.`,
  },
];

export function articleBody(guide: Guide) {
  const checked = new Date(guide.checked).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" });
  return `**${guide.applies}** · Sources checked ${checked}\n\n${guide.body.trim()}`;
}
