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

To **update** later, run the same command again. Your settings and saved jobs are kept: they live in your browser and in a `.job-finder` folder in your home directory, not in the app folder.

To **start it again** after closing it, open the `JobFinder` folder in Terminal or PowerShell and run `npm start`.

## First run

A setup wizard opens the first time and asks for:

1. **Your API key.** It's kept in your browser and only sent to Anthropic.
2. **Your resume.** Paste it as plain text.
3. **Preferences:**
   - Your home area, for hybrid or on-site jobs. Leave it blank if you only want remote jobs.
   - Your time zone for remote roles.
   - Your minimum salary.
   - Your current employer. Its jobs are always hidden.
   - The kinds of roles you never want to see, such as engineering, sales or people management.
4. **Your search profile.** Claude writes it from your resume. The PERFECT, STRONG and ADJACENT title lines decide which job titles the scanner keeps, so edit them until they read like the jobs you want.

Leave **"Also suggest companies that fit my resume"** ticked. Claude will suggest employers, the app checks which job board each one uses, and the clear matches are added to your list.

Then click **⚡ ATS scan**.

## Getting the companies you want

- **Add a company:** open Company Controls and type the company name, or paste a link to one of its job postings, into the finder. Then click Add next to the right match.
- **Get more suggestions:** click ✦ Discover in Company Controls. Each run looks at a different slice of companies.
- **Limit the scan to some industries:** use Search Preferences → Industry Filter.
- **Choose which titles get through:** use Search Preferences → Role Focus. "My profile titles" uses your search profile. Design, Engineering, Marketing and other presets are also there.

Workday-hosted job boards are currently blocked by Workday's bot protection. Employers that only post on Workday won't show up, so check those companies' career sites yourself.

## Two search modes

| Mode | What it does | Cost |
|---|---|---|
| **⚡ ATS scan** | Reads job boards directly for every tracked company, then has Claude score the new listings | A few cents |
| **Search open roles →** | Also runs Claude web searches across job boards for companies you don't track yet | About $0.50 to $1 |

## Privacy

Everything runs locally. Your resume, API key, search profile and results never leave your computer, except for the job descriptions and profile text sent to Anthropic's API for scoring.
