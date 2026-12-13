# Admin guide

## Who this guide is for

Admin. You decide on submitted work and applications, run the site's content and look after Spaces.

## Live URLs

- Admin dashboard: https://cilas.salahmohsen.com/admin
- Reviews waiting: https://cilas.salahmohsen.com/admin/reviews
- Applicants: https://cilas.salahmohsen.com/en/tower/applicants and https://cilas.salahmohsen.com/ar/tower/applicants
- Invite someone: https://cilas.salahmohsen.com/admin/invite
- Newsletter subscribers: https://cilas.salahmohsen.com/admin/subscribers
- Pigeon Tower home: https://cilas.salahmohsen.com/en/tower
- Inbox: https://cilas.salahmohsen.com/en/tower/inbox
- All Articles: https://cilas.salahmohsen.com/en/tower/articles
- All courses: https://cilas.salahmohsen.com/en/tower/courses
- Arabic Inbox: https://cilas.salahmohsen.com/ar/tower/inbox

## Start your day

1. Open **Inbox** (Arabic: **الوارد**).
2. Choose the **Needs you** (Arabic: **يحتاجك**) view.
3. Decide on each item, or write back. One row counts all waiting applicants and takes you to the Applicants page.
4. To decide on applicants, choose **Applicants** (Arabic: **المتقدّمون**) in the menu. The number beside it counts the course choices and programme applications that wait for a decision.

On **Home** (Arabic: **الرئيسية**), **Needs you** (Arabic: **مهام تحتاج إلى انتباهك**) lists the same kind of work. **Open Inbox** (Arabic: **افتح الوارد**), beside the **Latest** (Arabic: **الأحدث**) title, takes you to the Inbox. The dashboard is not in the menu. Open **Pigeon Tower** (Arabic: **برج الحمام**) at the top of the sidebar, then choose **Dashboard** (Arabic: **لوحة التحكم**). Its line says **Manage the site, courses and people** (Arabic: **إدارة الموقع والمقررات والأشخاص**). On a phone, choose **More** (Arabic: **المزيد**), then **Dashboard**.

## The dashboard menu

The dashboard menu is in these parts:

| Part           | What is in it                                                          |
| -------------- | ---------------------------------------------------------------------- |
| Admissions     | Forms, answers sent, Enrollments, programme memberships                |
| Teaching       | Courses, Sessions, programmes, Cycles, places                          |
| Publishing     | Articles, Publications, Events, Press                                  |
| Community      | Spaces, posts, comments, the Space introduction, privacy and rules     |
| Communications | Newsletters, mailing lists                                             |
| People         | People, accounts (shown as users), governance (super admins only)      |
| Site           | Media, redirects, site settings, email settings, registration defaults |
| AI             | Settings for AI assistants and study prompts                           |

At the top of the dashboard you also find **Applicants** (Arabic: **المتقدمون**), which opens the Applicants page in Pigeon Tower, **Reviews**, **Newsletter subscribers** and the notification bell. **Reviews** and **Newsletter subscribers** show in English here.

## Where each job is done

| Job                                   | Where                                                                                              |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Approve, decline or answer about work | Inbox. See [Inbox and Review](../flows/one-inbox-and-review.md).                                   |
| Ask the author for changes            | The dashboard. Open the item, write a note and choose **Request changes**.                         |
| Accept or decline applications        | The Applicants page. See [Registration and Enrollments](../flows/registration-and-enrollments.md). |
| Add Sessions, set a Cycle             | [Courses and Sessions](../flows/course-lifecycle-and-sessions.md).                                 |
| Add an Event                          | [Calendar and Events](../flows/calendar-and-events.md).                                            |
| Look after Spaces                     | [Pigeon Tower and Spaces](../flows/pigeon-tower-and-spaces.md).                                    |
| Invite, newsletter, site settings     | [Dashboard and site settings](../flows/dashboard-and-site-settings.md).                            |

## Ask someone to review an item

1. Open the item in your **Inbox**.
2. Choose **Show details** (Arabic: **اعرض التفاصيل**).
3. Choose **Assign reviewer** (Arabic: **تكليف مراجِع**).
4. Search by name or email, pick one or more people, then confirm.

## Known limits, permissions and common questions

- Only admins accept or decline applications. A fellow can read them but not decide. Only admins also publish work, set the Tier, assign reviewers, create Enrollments and create Events.
- Only super admins see Governance.
- A decision in the Inbox waits 5 seconds before it is final. Choose **Undo** (Arabic: **تراجع**) in that time.
- An Article or course under review opens in a side panel in its list. Its main button is **Review** (Arabic: **راجِع**), which opens it in the Inbox.
- The Inbox has no button for asking for changes. Use the dashboard, or write a message to the owner.
- While a new course proposal waits for review, its fellows cannot change its Sessions. After you decline it, they cannot change it at all. You still can.
- The check before review (title and description in one language, a course type, at least one Session) applies to fellows only. You can move a course to review without it.
- Some dashboard buttons show in English even when you use the dashboard in Arabic.

## Screenshot hints (for Afroto)

| Screen                     | Path                   | Role (`as_role`) | Viewport | Highlight                   |
| -------------------------- | ---------------------- | ---------------- | -------- | --------------------------- |
| Inbox, needs-you view      | `/en/tower/inbox`      | admin            | desktop  | "Needs you"                 |
| Dashboard home             | `/admin`               | admin            | desktop  | "Applicants" in the top bar |
| Reviews waiting            | `/admin/reviews`       | admin            | desktop  | "Waiting for review"        |
| Applicants page            | `/en/tower/applicants` | admin            | desktop  | "Waiting"                   |
| Applicants page on a phone | `/en/tower/applicants` | admin            | mobile   | "Waiting"                   |
| Arabic Applicants page     | `/ar/tower/applicants` | admin            | desktop  | "قيد الانتظار"               |
| Area menu (open it first)  | `/en/tower`            | admin            | desktop  | "Dashboard"                 |
| Arabic Inbox               | `/ar/tower/inbox`      | admin            | desktop  | "يحتاجك"                    |
