# Job Finder

Job Finder scans the job boards of hundreds of companies directly, including Greenhouse, Lever, Ashby, SmartRecruiters, Workable and more. It uses Claude to score every listing against your resume. It runs on your own computer, and your resume, API key and results stay there.

## What you need

- **Node.js 20 or newer.** Get it from [nodejs.org](https://nodejs.org) and pick the LTS version.
- **An Anthropic API key**, which pays for the AI scoring. Create one at [console.anthropic.com](https://console.anthropic.com) and add a few dollars of credit. Scoring uses Claude Haiku, and a typical daily scan costs a few cents.

## Install

**Mac or Linux.** Open Terminal and paste:

```bash
curl -fsSL https://raw.githubusercontent.com/benjamin-cooper/jobfinder/main/install.sh | bash
```

**Windows.** Open PowerShell and paste:

```powershell
irm https://raw.githubusercontent.com/benjamin-cooper/jobfinder/main/install.ps1 | iex
```

This downloads Job Finder into a `JobFinder` folder in your home directory, installs it, and opens it in your browser at http://localhost:4173.

On Mac and Windows the installer also asks two optional questions (both default to no):

- **Run in the background, starting when you log in.** Job Finder is then always at http://localhost:4173, without keeping Terminal or PowerShell open.
- **Open it at 8am each day.** Opening the app is what starts its daily scan, so this keeps your list fresh even if you forget. It only does anything while Daily scan is switched on in Settings, and it's skipped when Job Finder is already open in a tab.

The installer prints how to turn these off again.

To **update** later, run the same command again. Your settings and saved jobs are kept: they live in your browser and in a `.job-finder` folder in your home directory, not in the app folder. The app tells you when a newer version is out (it checks a small file on GitHub once a day).

If you didn't choose to run it in the background, **start it again** after closing it by opening the `JobFinder` folder in Terminal or PowerShell and running `npm start`.

## First run

A seven-step setup opens the first time:

1. **Your Anthropic key.** Paste it and click Check key. It's kept in your browser and only sent to Anthropic.
2. **Your resume.** Drop in a PDF, text or Markdown file, or paste the text. For Word files, save as PDF first.
3. **Location and pay:**
   - Your home area, for hybrid or on-site jobs. Leave it blank if you only want remote jobs.
   - Your time zone for remote roles.
   - Your minimum salary.
   - Your current employer. Its jobs are always hidden.
4. **What to skip:** kinds of roles you never want to see, such as engineering, sales or people management, and the industries you care about.
5. **Your search profile.** Claude writes it from your resume. The PERFECT, STRONG and ADJACENT title lines decide which job titles the scanner keeps, so edit them until they read like the jobs you want.
6. **Companies.** Pick ready-made groups, ask Claude to suggest companies that fit your resume, or add companies by name.
7. **Your first scan.**

You can run the setup again any time from Settings.

## Using it

The main page shows today's jobs, best match first. Each job has a score out of 100 and a breakdown (role, skills, industry, level, location, pay). Click a job's title for its actions: open the posting, track your application, write a cover letter, tailor your resume, add notes or hide the company. **Save** and **Not for me** sit under each job.

Everything else lives in **Settings**, top right.

## Getting the companies you want

- **Add a company:** in Settings, open Companies and type the company name, or paste a link to one of its job postings. Then click Add next to the right match.
- **Get more suggestions:** click Suggest more companies in Settings, Companies. Each run looks at a different slice of companies.
- **Limit the scan to some industries:** use Settings, Which jobs you see, Industries.
- **Choose which titles get through:** use Settings, Which jobs you see, Role focus. "My profile titles" uses your search profile. Design, Engineering, Marketing and other presets are also there.
- **Find jobs listed under names you don't search for:** after a scan, click Find titles I'm missing in Settings, Resume and profile. Claude reads the job titles that scan skipped, compares them with your search profile, and suggests groups of titles that fit, with real examples. Nothing is added until you tick it, and you can remove added titles later. A run costs a few cents. To have it run by itself after a scan (at most once a week), switch on Look for titles I'm missing under After each scan in Settings. It leaves a note under the scan summary, and still adds nothing until you approve.
- **Other roles at the same company:** a card shows up to two other roles at that company that scored 50 or more, with a Show this company button that filters the list to it. Nothing to switch on.
- **Hiring pulse:** each scan records how many roles each company has open and how many were posted in the last 30 days. A card mentions it only when it stands out: most of a company's roles are new, nothing has been posted in a month, or its open roles changed a lot over a few weeks. The change needs a few weeks of scans to show. Nothing to switch on.
- **Find companies like these:** in Settings, Companies, press Find companies like these. Claude looks at the companies behind jobs you saved, applied to, or that scored well, and suggests similar ones. Each is checked for a job board on Greenhouse, Lever or Ashby and listed with its open roles. Press Add to search on a company, or tick several and add them together, and every scan from then on reads their boards. Nothing is added until you do. About a cent per run.
- **Layoff news:** switch on Show layoff news for top companies in Settings and, about once a week, Job Finder looks up recent news headlines about the companies at the top of your results (Google News, no API key). A card shows a headline only when it is plainly about that company laying people off, labelled as not verified, with a link to the story. A card with no headline does not mean no layoffs. If Google asks it to slow down, it stops and waits six hours.
- **Keep the company list healthy:** a company that moves to a different job platform leaves its old board empty, and a scan can't tell. Switch on Keep my company list healthy in Settings and, after a scan, any Greenhouse, Lever or Ashby board that has been empty for two scans is looked for on the other two. A clear match is switched over (with an Undo), and an unclear one is offered for you to approve. Free, and it never touches Workday or Workable.

Workday-hosted job boards are currently blocked by Workday's bot protection. Employers that only post on Workday won't show up, so check those companies' career sites yourself.

## Two ways to scan

| Button | What it does | Cost |
|---|---|---|
| **Scan now** | Reads the job boards of every company you track, then has Claude score the new listings | A few cents |
| **Also search the web** | Also asks Claude to search the web for jobs at companies you don't track yet | About 50 cents to $1 |

Both can run once a day on their own: turn them on in Settings, Daily scan. A scan only runs while Job Finder is open in a browser tab, which is what the optional 8am opener is for (it only acts while Daily scan is on). A tab left open for days still scans once a day.

## Privacy

Everything runs locally. Your resume, API key, search profile and results never leave your computer, except for the job descriptions and profile text sent to Anthropic's API for scoring.
