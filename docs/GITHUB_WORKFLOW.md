# CampusOS — Complete GitHub Team Workflow Guide (3 Members)

This guide explains the full procedure for all 3 CampusOS team members to code individually on their own Windows laptops, merge everyone's code cleanly, avoid merge conflicts, and ensure our teacher can clearly see **who pushed what** on GitHub.

---

## Phase 1: Account & Repository Setup (Team Leader — 1 Person)
1. **Create GitHub accounts:** All 3 members sign up at `github.com` using their real names so the teacher can easily identify each contributor.
2. **Create the repository (Leader only):**
   - Click **`+`** (top-right) → **New repository**.
   - **Repository name:** `CampusOS`
   - **Visibility:** **Private** (recommended; add teammates & teacher) or **Public**.
   - Do **NOT** tick *Add a README* or *.gitignore* (we push directly from `E:\CampusOS`).
   - Click **Create repository** and copy the repo URL (`https://github.com/LEADER_USERNAME/CampusOS.git`).
3. **Invite teammates (and teacher):**
   - Go to **Settings → Collaborators → Add people** and invite Teammate 2 and Teammate 3 (they must accept the email/GitHub invite).
   - Add the teacher with **Read** access (or make the repo Public) so they can inspect commits.

---

## Phase 2: One-Time Git Setup on Each Laptop (All 3 Members)
1. **Install Git** from `git-scm.com/download/win` (click Next with default options).
2. Open **PowerShell** (or VS Code Terminal) and configure your name and **exact GitHub email**:
   ```powershell
   git config --global user.name "Your Full Name"
   git config --global user.email "your-exact-github-email@example.com"
   ```
   > **CRITICAL:** If this email does not match your GitHub account email, GitHub will **not** credit your commits to your profile!

---

## Phase 3: Connect `E:\CampusOS` & Create `main` + `dev` (Team Leader Only)
```powershell
cd E:\CampusOS
git init -b main
git add .
git commit -m "chore: initial CampusOS docs and project structure"
git remote add origin https://github.com/LEADER_USERNAME/CampusOS.git
git push -u origin main
```
*(When the Windows Git Credential Manager window pops up, click **Sign in with your browser** and authorize GitHub.)*

Create and push the `dev` branch:
```powershell
git checkout -b dev
git push -u origin dev
```

**Protect `main` on GitHub:**
- **Settings → Branches → Add branch protection rule** → Branch name: `main` → tick **Require a pull request before merging** → **Require approvals (1)** → **Save changes**.

---

## Phase 4: Teammates 2 & 3 Download the Project (One-Time)
```powershell
git clone https://github.com/LEADER_USERNAME/CampusOS.git
cd CampusOS
git checkout dev
```

---

## Phase 5: Daily Coding Workflow (Every Member, Every Task)
**Folder Ownership (prevents conflicts):**
- **Member A (Frontend & UX):** `frontend/`
- **Member B (Backend & DB):** `backend/`
- **Member C (AI & OOAD):** `ai-service/` and `docs/`

**For every new feature or fix, run these 5 steps:**
```powershell
# 1. Pull your teammates' latest merged code
git checkout dev
git pull origin dev

# 2. Create your own branch
git checkout -b feature/your-task-name

# 3. Write & test your code in VS Code, then check status
git status

# 4. Stage & commit with a clear message
git add .
git commit -m "feat(notices): add BSc/MSc targeted notice form"

# 5. Push your branch to GitHub
git push -u origin feature/your-task-name
```
*(For additional commits on the same branch, simply run `git push`.)*

---

## Phase 6: Combining Everyone's Code (Pull Request & Merge)
1. On GitHub, click **Compare & pull request** on your pushed branch.
2. Verify branches: **base: `dev`** ← **compare: `feature/your-task-name`**.
3. Write a short title + bullet summary and assign **1 teammate** as Reviewer → **Create pull request**.
4. Reviewer checks **Files changed** → **Review changes → Approve** → **Merge pull request → Create a merge commit → Confirm merge** *(preserves every member's individual commits in the history)*.
5. Teammates get the merged code anytime with:
   ```powershell
   git checkout dev
   git pull origin dev
   ```

---

## Phase 7: Resolving a Merge Conflict (If 2 People Edit the Same Lines)
```powershell
# While on your feature branch:
git pull origin dev
```
1. Open the conflicted file in **VS Code** and click **Accept Current**, **Accept Incoming**, or **Accept Both**.
2. Save the file, then commit and push:
   ```powershell
   git add .
   git commit -m "fix: resolve merge conflict with dev"
   git push
   ```

---

## Phase 8: End of Every 2-Week Sprint (Release to `main`)
1. Open a Pull Request on GitHub: **base: `main`** ← **compare: `dev`**.
2. Title it e.g. `Sprint 1 Release: Auth & Core Setup`.
3. One teammate approves & merges into `main` so `main` is always clean and demo-ready.

---

## Phase 9: How Our Teacher Verifies Everyone's Work
- **Insights → Contributors:** Visual commit graphs & lines added/deleted per teammate.
- **Commits tab:** Exact author, timestamp, and line-by-line code diff.
- **Pull Requests tab:** Every feature built and who reviewed/approved it.

### Golden Rules
1. Never code or push directly to `main`.
2. Never copy-paste a teammate's code and push it from your account — everyone pushes their own commits.
3. Commit small & regularly (2–4 commits/week per member).
4. Never push `.env`, `node_modules/`, `.venv/`, or `__pycache__/` (protected by `.gitignore`).
