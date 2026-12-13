# Dashboard and site settings

## Who this guide is for

Admin. It covers inviting people, sending the newsletter and changing how the site behaves. A Fellow or Student sees only their own work in the dashboard.

## Live URLs

- Admin dashboard: https://cilas.salahmohsen.com/admin
- Invite someone: https://cilas.salahmohsen.com/admin/invite
- Accounts: https://cilas.salahmohsen.com/admin/collections/users
- People: https://cilas.salahmohsen.com/admin/collections/people
- Newsletters: https://cilas.salahmohsen.com/admin/collections/newsletters
- Newsletter subscribers: https://cilas.salahmohsen.com/admin/subscribers
- Site settings: https://cilas.salahmohsen.com/admin/globals/site-settings
- Email settings: https://cilas.salahmohsen.com/admin/globals/email-settings
- Study prompts: https://cilas.salahmohsen.com/admin/globals/study-prompts
- Connect an AI assistant: https://cilas.salahmohsen.com/admin/ai-access

## Invite someone

1. Open https://cilas.salahmohsen.com/admin/invite. The page is **Invite someone** (Arabic: **دعوة شخص**).
2. Enter their **Email** (Arabic: **البريد الإلكتروني**) and **Name** (Arabic: **الاسم**), pick their **Roles** (Arabic: **الأدوار**) and the **Email language** (Arabic: **لغة الرسالة**).
3. Choose **Send the invitation** (Arabic: **إرسال الدعوة**).

We make the account and email a link to set a password. The link works for 7 days. To send another, open the account and choose **Send a new link** (Arabic: **إرسال رابط جديد**).

## Send the newsletter

1. Open https://cilas.salahmohsen.com/admin/collections/newsletters and create an issue.
2. Write the title and add a cover. In **Compose**, write the sections.
3. In **Audience and delivery**, choose **Send to**.
4. Choose **Send test to me** and read it in your inbox.
5. Choose **Send to the list**, then confirm. A sent issue cannot be sent again.
6. Check results under **Statistics**.

## See subscribers

1. Open https://cilas.salahmohsen.com/admin/subscribers. The page is **Newsletter subscribers** (Arabic: **مشتركو النشرة**).
2. Search by name or email.
3. Choose **Export for Mailchimp (CSV)** (Arabic: **تصدير إلى Mailchimp (CSV)**) or **Export everyone, with status** (Arabic: **تصدير الجميع مع الحالة**) to download the list.

## Change the site

1. Open https://cilas.salahmohsen.com/admin/globals/site-settings.
2. Pick a tab: **Contact**, **People pages** (turn each people page on or off), **Website content** (the announcement bar, the opening text of the home page and its common questions) or **Pigeon Tower rollout**.
3. Save.

## Add an announcement to the top bar

The bar at the top of every page shows your announcements first, then each course whose registration closes soon.

1. Open https://cilas.salahmohsen.com/admin/globals/site-settings and choose the **Website content** tab.
2. Under **Announcement bar**, choose **Add Announcement**.
3. Write the **Message**.
4. To add a link, fill in **Link**. For a page on this site, write its address without the language, for example `/courses`. The link then opens the English or Arabic page, the same language the visitor reads. For another website, write the full address, starting with `https://`.
5. Optional: write the **Link text**. If you leave it blank, the link says "Details".
6. Save. To write the Arabic message, change the language at the top of the page to Arabic, then write the message and save again.

Visitors who closed the bar see it again when you add, change or remove an announcement. To take an announcement down, delete its row and save.

## Change emails

1. Open https://cilas.salahmohsen.com/admin/globals/email-settings.
2. Edit **Brand**, **Newsletter** or **Emails**, then save.

## Set how a page looks in search results

1. Open a course, Article, Event, programme or Publication in the dashboard.
2. Choose the **SEO** (Arabic: **تحسين محركات البحث**) tab.
3. Write the title and the description, and add an image.
4. Save or publish as you do for the rest of the page.

Where your words show:

- For a course, Article, Event or Bridge year, search results and shared links use them.
- For a Publication, they show on the Articles page when it is filtered to that Publication. Shared links and the browser tab use them. Search engines do not list that filtered page.
- Other programmes have no page on the site, so it does not use what you write there.
- A Cycle has the same tab but no page, so the site does not use what you write there.

If you leave them empty, the site picks them from the page itself. For a course, Article or Event it uses the **Subtitle** first, then the main text. A Publication with no image here shares the site's own picture.

## Other settings

- Registration defaults hold the **Cycle template**, **Bridge template** and **Workshop template**.
- **Study prompts** hold the messages that the study buttons prepare.
- **Connect an AI assistant** explains how an admin can connect Claude or ChatGPT to draft courses and Articles. Drafts still go through review.
- Media holds pictures and files. Redirects send an old address to a new one.

## Known limits, permissions and common questions

- Only admins use these pages. Governance is for super admins.
- The newsletter list lives with the email service. People unsubscribe with the link in each issue.
- If the subscriber page says the list is off, a technical set-up step is missing. Ask whoever runs the site.
- Most dashboard buttons show in English even in Arabic.

## Screenshot hints (for Afroto)

| Screen                            | Path                                   | Role (`as_role`) | Viewport | Highlight                |
| --------------------------------- | -------------------------------------- | ---------------- | -------- | ------------------------ |
| Invite form                       | `/admin/invite`                        | admin            | desktop  | "Send the invitation"    |
| Newsletter list                   | `/admin/collections/newsletters`       | admin            | desktop  | "Newsletters"            |
| Subscribers                       | `/admin/subscribers`                   | admin            | desktop  | "Newsletter subscribers" |
| Site settings                     | `/admin/globals/site-settings`         | admin            | desktop  | "Website content"        |
| Email settings                    | `/admin/globals/email-settings`        | admin            | desktop  | "Brand"                  |
| Study prompts                     | `/admin/globals/study-prompts`         | admin            | desktop  | "Study prompts"          |
| SEO tab of an Article (needs one) | `/admin/collections/articles/<number>` | admin            | desktop  | "SEO"                    |
