> **This English translation is provided for demonstration only. If it differs from the Traditional Chinese version, the Traditional Chinese version prevails.**

Effective date: December 31, 2026

## In one sentence

**Your baby's name, records and photos are stored only on your phone and in your own Google Drive; our server does not keep them.** We receive your email address and debugging data only when you send feedback. When you tap "Sign out of all devices", we keep one record that can't be traced back to your email address (see the table below). At all other times, the server discards what it receives as soon as it is done with it.

## 1. Who handles your data

阿舍老師 ("we" or "us"). Contact: tutorarthurouat@outlook.com.

## 2. What data we come into contact with

Each feature is described separately. **We do not collect any data that is not listed here**: no location, contacts, list of other apps, advertising ID, IMEI or serial number, and the App contains no advertising or analytics SDKs.

| What you do | Where the data goes | What we receive | How long it is kept |
|---|---|---|---|
| Log records on your phone without signing in | Only on your phone | Nothing | — |
| Sign in with a Google account | Google gives the App your account email, name and profile picture, which the App uses to show which account you are signed in with. The App then sends the sign-in credential to our server in exchange for a "sign-in pass" (containing your Google account's permanent ID, email and expiry time, signed by us to prevent forgery). The pass is stored on your phone and used for update checks, feedback and format conversion | The sign-in credential (containing your Google account's permanent ID and email), used only to issue the pass | Account details and the pass stay on your phone and are cleared when you sign out. The pass lasts up to 180 days and is extended automatically while you use the App. The server keeps neither the sign-in credential nor the pass |
| Check for shared data and App updates (after signing in; automatically when the App opens, or manually) | Sent to our server | The sign-in pass (containing your Google account's permanent ID and email), the App version and platform (Android or iOS), the data format versions the App supports, and the versions of shared data on your phone | Used to confirm your identity and reply with updates, then discarded and never written to the database. The server only remembers in memory how many times this account has checked today (counted by the account's permanent ID), cleared every day at midnight Taipei time |
| Turn on "Sync records to cloud" | Stored in an area of **your own** Google Drive that only the App can read (you cannot see it in Drive) | Our server receives nothing | Kept by your Google account until you delete it |
| Turn on "Save photos to cloud" | Stored in the photos folder inside the App's own folder in **your own** Google Drive, where you can see and delete them yourself; location and other embedded details are removed before upload, and file names are random IDs | Our server receives nothing | Photos in the cloud are kept by your Google account until you delete them, or until no record uses them and the App moves them to the trash; see "Photos in the cloud" below. Once the upload is confirmed, the phone only temporarily keeps photos that were recently added or viewed. They are deleted after 7 days without being viewed and downloaded from the cloud when you want to see them again; see "Temporary files on your phone" below |
| Picking photos, importing and exporting | Only on your phone: the operating system gives the App a copy of the photo or export file you pick (the copy of a photo includes its original embedded details, such as location), and exporting and importing also create unencrypted temporary files | We receive nothing | Deleted right after use. If the App is closed before that, they are deleted the next time you open it |
| Export | Encrypted and saved to **your own** Google Drive (in the App's own folder); the key is stored in an area of Google Drive that only the App can read | Our server receives nothing and never gets the key | Kept by you |
| Import an export file from an older version whose format is not compatible | After decrypting on your phone, the App temporarily sends the record data (baby names and record contents, **without photos or email**) to our server to convert the format | This record data and the sign-in pass | **Not kept before or after conversion, and the contents are not logged.** Each account can convert up to 5 times per day; the count is kept only in server memory |
| Send feedback | Sent to our server and stored in the database | See Section 3 | Kept for 90 days; reports past that are deleted the next time someone sends feedback or an admin looks at the reports. They may be deleted earlier once debugging is done. In addition, the server remembers in memory how many times this account has tried to send feedback today (counted by the account's permanent ID), cleared every day at midnight Taipei time and never written to the database |
| Sign out of all devices | Sent to our server and stored in the database | The sign-in pass. The database keeps only one record: your Google account's permanent ID hashed with our key, plus the time you tapped it, used to refuse sign-in passes issued before that time. Neither your email address nor the account ID itself is stored | Kept for 180 days, then deleted the next time the server starts (by then every pass issued before it has expired). In addition, the server remembers in memory how many times this account has tapped it today, cleared every day at midnight Taipei time |
| Saving a photo to the phone's photo album | A copy goes to your phone's album, the same as the file in the App | We don't receive it | Kept by you; the App does not delete it (see Section 7) |
| Usage logs and crash information on your phone | Only on your phone | We receive nothing (unless you send feedback) | Deleted automatically after 7 days, and when you sign out yourself |
| Sign in with Google at the top right of the website's home page (administrators only) | The sign-in credential is sent to our server to check whether you are an administrator | The sign-in credential (containing your Google account's permanent ID and email) | Discarded after use and never written to the database. The server remembers in memory how many times this account has tried to sign in today (counted by the account's permanent ID), cleared every day at midnight Taipei time. Administrators keep a signed-in session and an activity log for the admin console (time, account, what was done and the result; no contents or IP addresses; kept for 180 days); if a removed administrator connects again with an old session, one refused entry is recorded too |
| Signing in with Google under "My records" on the website | Your browser reads **your own** Google Drive directly and shows it on the page; it only reads, and never changes or deletes anything. The page also asks our server for the names of foods and units, without any of your data | Our server receives neither your account, nor the permission Google gives, nor your records | Your records are not stored in the browser and are gone once the page is closed. The browser keeps your e-mail, your name and the permission from Google (valid for one hour), so that you don't have to sign in again after closing the page. "Sign out" clears them; without signing out they stay, so please remember to sign out on somebody else's computer |
| The App crashes | Android: if your phone settings allow sharing diagnostic data with Google, Google Play gives us crash statistics that do not identify you. iPhone: if you allow "Share with App Developers" for analytics in your phone settings and the App was installed from the App Store or TestFlight, Apple gives us crash reports that do not identify you | Statistics or reports that do not identify you | As set by Google Play or Apple |

In addition, our hosting provider (Render) keeps connection records in its system logs for 7 days; its official documentation does not say whether these include your IP address. We do not keep IP addresses ourselves, and our program logs do not record email addresses or sign-in credentials.

**Temporary files on your phone**: the App checks for and deletes expired temporary files when you open it or return to it, so after the period ends they are actually deleted the next time you use the App. For photos already saved to the cloud:

- The 7 days count from the last time the photo was shown in the App. Before deleting the phone's temporary copy, the App first confirms that your Google Drive still has the same photo. If it cannot confirm this (no network, not signed in, signed in with another account, or Drive provides no information to check against), the copy stays until it can.
- If you delete a photo directly in Google Drive while the phone still has a temporary copy, the App can still show it. When that copy expires and one of your records still uses the photo, the App keeps the phone's copy as the last one; if "Save photos to cloud" is on, it is uploaded again.
- If you sign out while your sign-in has expired, the photos on the phone (temporary copies included) stay and can still be seen; when you sign out yourself otherwise, they are deleted too (see Section 7).

**Photos in the cloud**: "Save photos to cloud" can be turned on only after "Sync records to cloud" is on.

- When you delete a photo or a whole record in the App, or replace data during an import so that a photo is no longer used, the phone's copy is deleted right away and the copy in the cloud is moved to the trash of your Google Drive, where Google removes it under its own rules (currently after 30 days). To delete it permanently right away, empty the trash in Google Drive yourself. If there is no network or you are not signed in at the time, this happens once the App can reach your Google Drive again. When "Sync records to cloud" is off, only the copy uploaded by this phone (since the App was last installed) is handled.
- While "Sync records to cloud" is on, the App compares the photos it has saved in your Google Drive with your records automatically once a day, and also whenever you tap "Sync now". Photos that no record uses and that have been stored for more than 7 days are moved to the trash, whichever phone uploaded them. Each photo is moved only once, and the App marks the file as having been moved: if you restore it from the trash yourself, the App will not move it again, so please delete it yourself when you no longer need it. Photos that a record still uses but that are in the trash are restored (if the whole folder is in the trash, please restore the folder yourself). Photos that a record still uses but that are missing from the cloud are uploaded again if the phone still has them and "Save photos to cloud" is on. This comparison takes place only between your phone and your Google Drive; our server receives nothing. Other files you put in Google Drive yourself and export files are not affected.
- So please delete photos in the App. If you delete one only in Google Drive while a record still uses it, it may be restored or uploaded again.
- When you turn off "Save photos to cloud", the App first downloads all photos back to the phone and only then turns it off; photos already in Google Drive stay there. If they cannot all be downloaded because the phone is short of space or there is no network, it is not turned off. When the App turns it off together with record sync, that is, before an import, after you switch Google accounts, or when you choose to turn sync off during a sync conflict, photos are not downloaded first.

**Running in the background and notifications**: while exporting, importing, syncing for the first time, or downloading or uploading many photos, the App shows a "work in progress" notification so that it can finish even when you switch to another app. It stops as soon as the work is done and does not otherwise run in the background. The notification shows only progress, never your baby's name or the content of your records. The first time it is needed, your phone asks whether to allow it. If you do not allow it, the work still goes on; you just will not see the progress notification.

## 3. What feedback sends

After you tap "Send", the App first lists the items to be sent, and nothing is sent until you tap "Confirm and send".

- **Always sent**: your email address (taken from the sign-in pass and used to reply to you; this is the only personal data in feedback), the description you write, the feedback number, your phone's time and time zone, an install ID (a random code generated the first time the App opens, used to tell apart different phones on the same account), the App version and shared data versions, a settings summary (week start day, theme, cloud switches and sign-in status, plus counts such as the number of babies, records, photos and pending uploads; no baby names or record contents), your phone model and system version, your screen size and pixel density, the system text size, whether dark mode is on, and your phone's language setting.
- **Also sent when you choose "Report a problem"**: phone status (for example, free storage, battery level and network type), cloud sync status, usage logs from the last 7 days, the reason the App last ended abnormally, crash details from the last 7 days (the program's error messages), and an excerpt of the App's own system logs. These logs **contain no baby names, notes or record contents**. Any email address, sign-in credential, file name, baby name or IP address that appears in the logs is masked before sending.
- **Never sent**: screenshots, photos, location, IP address.
- We keep your description exactly as written, so please do not include personal data such as your baby's full name.
- If there is no network when you send, the feedback is saved on your phone and resent automatically the next time you open the App, for up to 30 days.

## 4. Purposes

- Providing shared data and App updates and preventing abuse (update checks).
- Converting the format of export files from older versions (when importing).
- Replying to your feedback and finding and fixing problems (feedback).

We do not use your data for any purpose other than those above, and we do not sell, rent or use it for advertising.

## 5. Where data is stored and who receives it

- Our server and database are located in **Singapore** (Render and Neon data centers); feedback is stored there.
- Cloud sync and export data are stored in your own Google account and kept by Google. Your phone's automatic backups are stored in your own Google account (Android) or iCloud (iPhone, when iCloud Backup is on), kept by Google and Apple respectively; Apple's privacy policy is at <https://www.apple.com/legal/privacy/>.
- Services that help us operate: Google (sign-in, Google Drive, Google Play), Render (hosting, with Cloudflare protection in front), Neon (database). These services only provide technical services to us. Google's privacy policy is at <https://policies.google.com/privacy>, Render's at <https://render.com/privacy>, and Neon's at <https://neon.com/privacy-policy>.
- Except where required by law (for example, a lawful request from a court or prosecutors), we do not provide your data to anyone else.

## 6. Use of Google user data

The App uses your Google data in accordance with the Google API Services User Data Policy, only to provide features you can see, never passing it to third parties or using it for advertising:

| Permission | Purpose | When it is requested |
|---|---|---|
| Basic profile (email, name, profile picture) and authentication | Sign-in, showing your account in the App, update checks, contact details for feedback | When you tap sign in |
| Access only to the App's own Drive data area (`drive.appdata`) | Record sync, storing the export file key, and showing your records on the website | When you turn on cloud features, export or import for the first time, or sign in under "My records" on the website (requested only when needed) |
| Access only to files created by the App or chosen by you (`drive.file`) | Saving and reading export files, photos in the cloud | When you turn on cloud features, export or import for the first time, or sign in under "My records" on the website (requested only when needed) |

The App does not read any other files in your Google Drive. We (the developers) do not read the data in your Google Drive; it is read and written only by the App on your phone; when you sign in under "My records" on the website, your browser reads it directly.

## 7. Your rights

Under the Personal Data Protection Act, you may exercise the following rights over the data we keep about you (in practice, only feedback and the "Sign out of all devices" record): to inquire about or review it, to request a copy, to request additions or corrections, to request that we stop collecting, processing or using it, and to request its deletion.

- How: email tutorarthurouat@outlook.com, stating your email address and what you would like us to do.
- Timing: we reply to requests to inquire, review or copy within 15 days, and to requests to correct, stop or delete within 30 days; where necessary, we may extend this as permitted by law and will let you know.
- You manage the data on your phone and in your Google Drive yourself: deleting a baby in the App deletes the records and photos on this phone and the matching data in your Google Drive; this is permanent and does not go to the trash. When "Sync records to cloud" is on, this includes records and photos uploaded by other phones; the other phones delete the records the next time they sync, and the photo files when the App is used after 7 days at the latest. If "Sync records to cloud" has never been on, only photos uploaded by this phone (since the App was last installed) are deleted; please delete any others yourself in the App's photos folder in Google Drive. Exported files are not deleted; please delete them in Google Drive yourself.
- The data on this phone belongs to one Google account only: signing in with another account is refused; to switch accounts, first sign in with the original account and then sign out. When you sign out yourself ("Sign out" or "Sign out of all devices" in the account menu), the App deletes the babies, records, photos (temporary copies included), sync state, account details, usage logs and crash information on this phone. It deletes them from this phone only and does not touch the data in your Google Drive; signing in again with the same account lets you get them back from the cloud. Settings that belong to this phone, such as appearance and the first day of the week, stay. Before signing out, the App first checks that everything is in the cloud; if some data is only on this phone, or "Sync records to cloud" is off, it warns you first (you can export first). Signing out while your sign-in has expired does not delete the data on the phone.
- Photos saved to the phone's album are separate copies: deleting a photo or record, signing out or removing the App does not delete them; please delete them in the album yourself. If your album backs itself up to a cloud, they are backed up too.

## 8. What happens if you do not provide data

- Not signing in: you can still log records and view statistics and results on your phone, but you cannot update shared data, use cloud sync, export or import, or send feedback.
- Not sending feedback: no feature is affected; we just will not know about the problems you run into.

## 9. Children

The App's users are parents and caregivers, not children. The baby data you record stays only on your phone and in your own Google Drive, and we do not collect it.

## 10. Data security

- All connections between your phone and our server use encryption (HTTPS).
- Export files are fully encrypted, and the key is stored only in your own Google Drive.
- The server keeps only feedback, administrators' signed-in sessions and activity log, and the "Sign out of all devices" record; all other data is processed in memory and discarded after use.
- Only our administrators can view feedback.

## 11. Changes to this Policy

We may change this Policy. After a change, the first time you open the App you will see the updated "Data Use Principles" and must confirm them before continuing. The updated Policy is published both in the App and on the website. If we want to use your data in a new way, we will notify you and ask for your consent first.

## 12. Contact us

阿舍老師
Email: tutorarthurouat@outlook.com
Website: <https://mama-fufood.github.io/mama-fufood-web/>
