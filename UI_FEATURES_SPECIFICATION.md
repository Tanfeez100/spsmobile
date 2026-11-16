# 📱 Star Public School (SPS) Mobile App — Complete UI Design & Features Specification

> **Version:** 2.0 (Stitch Unified Redesign)  
> **Target Audience:** School Administration, UI/UX Designers, React Native / Expo Developers  
> **Platform Support:** Android & iOS (Expo SDK 54, React Native 0.81, EAS OTA Updates)  
> **Design Philosophy:** Stitch Enterprise Design System — Clean white canvas, Royal Blue brand accents, warm Golden Star elements, high legibility typography, and accessible micro-interactions.

---

## 📑 Table of Contents

1. [App Architecture & Navigation Hierarchy](#1-app-architecture--navigation-hierarchy)
2. [Stitch Design System & Design Tokens](#2-stitch-design-system--design-tokens)
3. [Authentication & Onboarding Screens](#3-authentication--onboarding-screens)
   - 3.1 [Login & Portal Switcher Screen](#31-login--portal-switcher-screen)
   - 3.2 [Student First-Time Password Setup Screen](#32-student-first-time-password-setup-screen)
   - 3.3 [Legal, Privacy Policy & Terms Modal](#33-legal-privacy-policy--terms-modal)
4. [Teacher / Faculty Portal Screens](#4-teacher--faculty-portal-screens)
   - 4.1 [Faculty Header & Universal Navigation](#41-faculty-header--universal-navigation)
   - 4.2 [Screen 1: Faculty Home & Overview](#42-screen-1-faculty-home--overview)
   - 4.3 [Screen 2: GPS Attendance (Check In / Check Out & Leave Apply)](#43-screen-2-gps-attendance-check-in--check-out--leave-apply)
   - 4.4 [Screen 3: Daily Student Attendance Marker](#44-screen-3-daily-student-attendance-marker)
   - 4.5 [Screen 4: Student Directory & Roster](#45-screen-4-student-directory--roster)
   - 4.6 [Screen 5: Examination Marks Entry (Submit Marks)](#46-screen-5-examination-marks-entry-submit-marks)
   - 4.7 [Screen 6: Examination Marks Review (View Marks)](#47-screen-6-examination-marks-review-view-marks)
   - 4.8 [Screen 7: Class Attendance Analytics & Reports](#48-screen-7-class-attendance-analytics--reports)
   - 4.9 [Screen 8: Individual Student Attendance History](#49-screen-8-individual-student-attendance-history)
   - 4.10 [Screen 9: Faculty Punch Log & Attendance History](#410-screen-9-faculty-punch-log--attendance-history)
   - 4.11 [Screen 10: Academic Holiday Calendar](#411-screen-10-academic-holiday-calendar)
5. [Student & Parent Portal Screens](#5-student--parent-portal-screens)
   - 5.1 [Student Header & Profile Switcher](#51-student-header--profile-switcher)
   - 5.2 [Screen 1: Student Dashboard (Home)](#52-screen-1-student-dashboard-home)
   - 5.3 [Screen 2: Student Attendance Record & Calendar](#53-screen-2-student-attendance-record--calendar)
   - 5.4 [Screen 3: Student Leave Application & Tracking](#54-screen-3-student-leave-application--tracking)
   - 5.5 [Screen 4: Student Fee Management Dashboard](#55-screen-4-student-fee-management-dashboard)
   - 5.6 [Screen 5: Examination Results & Digital Report Card](#56-screen-5-examination-results--digital-report-card)
   - 5.7 [Screen 6: Student Profile & ID Card View](#57-screen-6-student-profile--id-card-view)
   - 5.8 [Screen 7: School Notifications & Circulars Center](#58-screen-7-school-notifications--circulars-center)
6. [Design Patterns & UI Component Catalog](#6-design-patterns--ui-component-catalog)
7. [Over-The-Air (OTA) Updates & Offline Resilience](#7-over-the-air-ota-updates--offline-resilience)

---

## 1. App Architecture & Navigation Hierarchy

The application adopts a dual-portal architecture, dynamically switching layout, navigation bars, and capabilities based on the authenticated user's role (`teacher` vs `student`).

```mermaid
flowchart TD
    A["App Launch / Auto Login Check"] --> B{"Session Stored?"}
    B -- No --> C["Login Screen\n(Teacher / Student Toggle)"]
    B -- Yes (Role: Student & Needs Password) --> D["Student Password Setup"]
    B -- Yes (Role: Teacher) --> E["Teacher Portal\n(Faculty Workstation)"]
    B -- Yes (Role: Student) --> F["Student Portal\n(Learner & Parent Desk)"]

    C --> E
    C --> F

    subgraph TeacherPortal["Teacher Portal Modules"]
        E --> T1["Home (Dashboard & Stats)"]
        E --> T2["Check In/Out (Geofenced GPS Punch)"]
        E --> T3["Add Attendance (Class Roster)"]
        E --> T4["Student Directory"]
        E --> T5["Marks Entry (Term Exams)"]
        E --> T6["Marks Review (Class Analysis)"]
        E --> T7["Reports (Class Monthly Analytics)"]
        E --> T8["Punch Log (Faculty Attendance)"]
        E --> T9["Holiday Calendar"]
    end

    subgraph StudentPortal["Student Portal Modules"]
        F --> S1["Home (Academic Overview)"]
        F --> S2["Attendance Calendar"]
        F --> S3["Leave Application"]
        F --> S4["Fee Dashboard & Vouchers"]
        F --> S5["Report Card & Results"]
        F --> S6["Student Profile & ID"]
        F --> S7["Broadcast Notifications"]
    end
```

---

## 2. Stitch Design System & Design Tokens

The **Stitch Design System** is tailored specifically for institutional clarity, enterprise grade trust, and effortless mobile one-handed usability.

### 2.1 Color Palette

| Token Name | Hex Code | UI Usage |
| :--- | :--- | :--- |
| **Primary Navy** | `#1e3a8a` | Primary branding, deep headers, emphasis buttons, active indicators |
| **Brand Blue** | `#2563eb` | Secondary buttons, action pills, interactive links, active tab highlights |
| **Light Blue Tint** | `#eff6ff` | Subtle badge backgrounds, active filter container, highlight panels |
| **Golden Star Amber** | `#f59e0b` / `#d97706` | Brand star emblem, academic excellence badges, award icons, warning states |
| **Canvas Background** | `#f8fafc` | Universal mobile app background canvas, anti-glare soft slate |
| **Card Surface** | `#ffffff` | Elevated cards, forms, modals, dropdown sheets |
| **Success Emerald** | `#10b981` / `#059669` | Present status, fee paid badges, approved leave, pass grades |
| **Danger Rose** | `#f43f5e` / `#e11d48` | Absent status, overdue fee, rejected leave, logout action |
| **Warning Amber** | `#f59e0b` | Late arrival, pending review, partial payment |
| **Neutral Slate Text** | `#0f172a` | Primary heading, student names, numeric metric values |
| **Muted Slate Text** | `#64748b` | Subheadings, timestamps, field labels, metadata |
| **Border Slate** | `#e2e8f0` | Subtle hairline card dividers, outline buttons, input borders |

### 2.2 Typography Scale

- **Display Title (Hero):** 22px – 24px, Bold (Font Weight: 800), Line Height: 28px
- **Section Heading:** 16px – 18px, Bold (Font Weight: 700), Line Height: 22px
- **Card Title / Subhead:** 14px – 15px, Semi-Bold (Font Weight: 600)
- **Body Regular:** 13px – 14px, Regular (Font Weight: 400), Line Height: 18px
- **Caption / Meta:** 11px – 12px, Medium (Font Weight: 500)
- **Badge / Micro Tag:** 10px, Bold (Font Weight: 700), All-Caps, Letter Spacing: +0.4px

### 2.3 Radii & Elevation Standards

- **Pill / Circular:** `borderRadius: 9999` (Used for chips, avatars, toggle tabs, status pills)
- **Cards & Containers:** `borderRadius: 16` to `20` (Soft rounded corners)
- **Input Fields & Buttons:** `borderRadius: 12` to `14`
- **Card Shadow:**
  ```javascript
  shadowColor: "#0f172a",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.05,
  shadowRadius: 8,
  elevation: 2,
  ```

---

## 3. Authentication & Onboarding Screens

### 3.1 Login & Portal Switcher Screen
The login screen greets users with the school's identity and allows rapid switching between **Faculty/Teacher** and **Student/Parent** credentials.

#### Visual Layout & Elements:
1. **School Branding Header:**
   - Centered circular Star Public School Crest (`logo.png`).
   - Official School Title: *"Star Public School"*.
   - Institutional Subtitle: *"Learning, discipline and daily progress"*.
2. **Segmented Role Selector:**
   - Dual-tab toggle pill: `[ 👨‍🏫 Teacher / Faculty ]` | `[ 🎓 Student / Parent ]`.
   - Smooth animated active background in Brand Blue (`#2563eb`) with white text.
3. **Form Card:**
   - **Teacher Mode:**
     - Email or Username input field with `@` leading icon.
     - Password input field with lock icon and Show/Hide toggle eyeball.
     - "Remember Me" checkbox preserving session credentials safely in encrypted storage.
     - Primary Action Button: `Sign In as Faculty →` (Full width, gradient-feel Navy/Blue, elevation).
   - **Student Mode:**
     - Roll Number / Admission Number input with user icon.
     - Date of Birth / Password field.
     - Helper text: *"First time logging in? Use your default DOB (YYYY-MM-DD) to set up your password."*
     - Primary Action Button: `Sign In as Student →`.
4. **Footer Links:**
   - Quick Support Hotline button (direct dial: `+91 9006457330`).
   - Privacy Policy & Terms of Service clickable triggers.

---

### 3.2 Student First-Time Password Setup Screen
Triggered when a student logs in with temporary default credentials for the first time.

#### Features & Validation:
- **Hero Graphic:** Friendly shield illustration symbolizing security.
- **Form Fields:**
  - `New Password`: Minimum 6 characters, alphanumeric recommendation.
  - `Confirm New Password`: Real-time matching indicator (Green checkmark if matching, Red alert if mismatch).
- **Security Tips:** Display of 3 clear rules for password strength.
- **Action:** `Activate My Account & Continue`.

---

### 3.3 Legal, Privacy Policy & Terms Modal
Institutional transparency screen meeting Google Play Store requirements.

#### Features:
- Clean segmented switcher: `[ Privacy Policy ]` | `[ Terms of Service ]` | `[ Contact School ]`.
- Detailed clauses explaining:
  - GPS Geofence data usage (strictly for teacher check-in/out during school hours; never tracked continuously).
  - Student academic, fee, and attendance record confidentiality.
  - Emergency contact details and support office hours.
- Top `Close` button and bottom `I Understand` dismissal button.

---

## 4. Teacher / Faculty Portal Screens

```
┌────────────────────────────────────────────────────────┐
│  ⭐ STAR PUBLIC SCHOOL              [ 🚪 Logout ]      │
│  MOHAMMAD TANFEEZ                                      │
│  [ 👤 FACULTY PORTAL ]                                 │
├────────────────────────────────────────────────────────┤
│  [ Home ]  [ Attendance ▼ ]  [ Marks ▼ ]  [ Reports ▼ ]│
└────────────────────────────────────────────────────────┘
```

### 4.1 Faculty Header & Universal Navigation
- **Golden Star Emblem:** Glowing circular badge (`#f59e0b`).
- **Personalized Greeting:** Upper-case teacher name (`session.user.name`).
- **Role Pill:** Indigo/Blue pill: `FACULTY PORTAL`.
- **Quick Logout:** Top-right red outline pill with door icon.
- **Horizontal Sticky Tab Bar:**
  - `Home`: Overview & quick links.
  - `Attendance`: Check In/Out, Add Attendance, Students, Holidays.
  - `Marks`: Submit Marks, View Marks.
  - `Reports`: Class Reports, Student History, My Punch Log.

---

### 4.2 Screen 1: Faculty Home & Overview
The central cockpit for teachers upon entering the application.

```
┌────────────────────────────────────────────────────────┐
│  Teacher Welcome Card                                  │
│  (MT)  Mohammad Tanfeez        📅 Monday, 16 Nov 2026  │
│        Assigned: Class 10 - A                          │
├────────────────────────────────────────────────────────┤
│  TODAY'S CLASS ATTENDANCE                              │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐   │
│  │ 42 Total │ │38 Present│ │ 3 Absent │ │  1 Late  │   │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘   │
├────────────────────────────────────────────────────────┤
│  QUICK ACTIONS                                         │
│  [📍 Check In/Out]       [📝 Add Attendance]          │
│  [📊 Enter Marks ]       [📈 Class Reports ]          │
│  [⏰ My Punch Log]       [🗓️ Holiday Calendar]       │
└────────────────────────────────────────────────────────┘
```

#### Key Capabilities:
1. **Teacher Welcome Card:**
   - Dynamic avatar circle with teacher's initials.
   - Assigned Class pill: `Class 10 - A`.
   - Full date display with day of week.
2. **Attendance Metric Grid (4 Stitch Metric Cards):**
   - **Total Enrolled:** Blue theme.
   - **Present Today:** Green theme with upward progress indicator.
   - **Absent Today:** Soft red alert badge.
   - **Late Arrivals:** Amber badge.
3. **Quick Action Tiles (2-Column Grid):**
   - Deep tactile press effect (`opacity: 0.85`, soft border glow).
   - High-contrast icons: Location pin, Checklist, Marks sheet, Graph, Clock, Calendar.
   - Instantly routes to respective tab without navigating deep sub-menus.

---

### 4.3 Screen 2: GPS Attendance (Check In / Check Out & Leave Apply)
Provides geofenced campus verification for faculty arrival and departure, alongside leave application.

#### Features & Layout:
1. **GPS Geofence Status Card:**
   - Real-time coordinates fetch via `expo-location`.
   - Campus Distance Gauge: *"You are 24 meters from school building (Within 100m Allowed Zone)"*.
   - Green Shield: `Campus Geofence Verified` vs Red Warning: `Outside Campus Radius`.
2. **Action Punch Buttons:**
   - **Punch In Button:** Active before check-in. Displays current live clock. Tapping registers GPS location and timestamp.
   - **Punch Out Button:** Active once checked-in.
3. **Early Departure Explanation Modal:**
   - If teacher checks out before official closing time (2:00 PM), a prompt requests reason (e.g., "Official Duty", "Medical Urgent", "Half Day Permission").
4. **Faculty Leave Application Form (Collapsible Accordion):**
   - Leave Category Dropdown: `Casual Leave`, `Medical Leave`, `Maternity Leave`, `Emergency Leave`, `Duty Leave`.
   - Date Pickers: `From Date` to `To Date`.
   - Reason Text Box: Multi-line description.
   - `Submit Leave Request` action.
5. **My Leave History List:**
   - Historical cards with date range, leave type, and status badges (`Pending`, `Approved`, `Rejected`).

---

### 4.4 Screen 3: Daily Student Attendance Marker
The core daily workflow for class teachers to take morning roll call.

#### Features & Layout:
1. **Control Header Bar:**
   - Date Navigator: `< Yesterday | Today | Tomorrow >` with native date picker trigger.
   - Class & Section selector dropdown.
   - Holiday banner: If selected date is a Sunday or gazetted holiday, an informative amber banner disables editing.
2. **Batch Fast-Actions:**
   - `[ ✅ Mark All Present ]` (One-tap fill for high efficiency).
   - `[ 🔄 Reset All ]`.
3. **Student Roster List:**
   - Each row item features:
     - Avatar circle with student initials.
     - Student Name (Bold, 15px).
     - Roll Number & Admission ID subtitle.
     - **3-State Status Pills:**
       - `P` (Present) — Emerald Green fill when active.
       - `A` (Absent) — Rose Red fill when active.
       - `L` (Late) — Amber Yellow fill when active.
4. **Sticky Floating Counter & Save Bar:**
   - Always visible at the bottom of the screen.
   - Real-time tally: `Total: 42 | P: 38 | A: 3 | L: 1`.
   - Large green button: `Save Attendance`.
   - Confirmation toast upon successful cloud sync.

---

### 4.5 Screen 4: Student Directory & Roster
Searchable directory of all students in the teacher's assigned classes.

#### Features & Layout:
1. **Filter & Search Bar:**
   - Live search input: filter by name or roll number with clear `✕` button.
   - Class & Section dropdown switcher.
2. **Student Profile Cards:**
   - Student photo / avatar.
   - Full Name, Gender, Roll Number, Blood Group.
   - Parent / Guardian Name.
   - Direct Call Button: Opens phone dialer with parent's registered mobile number.

---

### 4.6 Screen 5: Examination Marks Entry (Submit Marks)
Enables teachers to enter terminal exam scores directly from their mobile phone.

#### Features & Layout:
1. **Exam Configuration Bar:**
   - **Terminal Picker:** `First Term`, `Second Term`, `Third Term`, `Annual Exam`.
   - **Class & Section Picker:** e.g., `Class 10 - A`.
   - **Subject Picker:** `Mathematics`, `Science`, `English`, `Social Science`, `Hindi`, `Urdu`, `Sanskrit`.
   - **Max Marks & Passing Marks input:** e.g., Out of 100, Passing: 33.
2. **Student Marks Input Sheet:**
   - Compact table listing each student.
   - Number-pad numeric input box for entered marks.
   - Instant dynamic validation: Highlights in red if entered mark > Max Marks.
   - Automatic live grade pill: Displays `A+`, `A`, `B`, `C`, `F` dynamically as marks are typed.
3. **Submission Bar:**
   - `Save & Submit Marks` button with confirmation alert.

---

### 4.7 Screen 6: Examination Marks Review (View Marks)
Allows reviewing and auditing submitted marks.

#### Features & Layout:
1. **Analytics Summary Header:**
   - Class Average Score.
   - Highest Score in Class & Topper name.
   - Pass Percentage Bar (e.g., `92% Passed`).
2. **Student Results List:**
   - Rank / Position badge.
   - Student Name & Roll Number.
   - Total Marks Obtained / Max Marks.
   - Percentage & Grade Pill.

---

### 4.8 Screen 7: Class Attendance Analytics & Reports
Monthly aggregate view of class performance.

#### Features & Layout:
1. **Month & Year Picker:** Swappable month selector.
2. **Class Overview Progress Donut / Bar:**
   - Average Monthly Attendance Rate (e.g., `89.4%`).
3. **Student-wise Monthly Summary Table:**
   - Columns: Student Name, Total School Days, Days Present, Days Absent, Attendance %.
   - **Low Attendance Alert:** Students with attendance `< 75%` are highlighted with a red warning badge for prompt parent notification.

---

### 4.9 Screen 8: Individual Student Attendance History
Deep-dive into a single student's attendance track record across the academic session.

#### Features & Layout:
- Student Search & Picker.
- Metric Pills: Total Working Days, Present Days, Absent Days, Leave Days.
- Chronological timeline of every day marked Absent or Late with dates.

---

### 4.10 Screen 9: Faculty Punch Log & Attendance History
Faculty member's personal attendance records.

#### Features & Layout:
1. **Monthly Statistics Card:**
   - Days Present, Leaves Approved, Half Days, Total School Hours Logged.
2. **Daily Punch Records Timeline:**
   - Date & Day card.
   - Punch In Time (e.g., `07:52 AM`) & Geofence Verified tag.
   - Punch Out Time (e.g., `02:05 PM`).
   - Duration pill: `6h 13m`.
   - Early check-out reason notes if applicable.

---

### 4.11 Screen 10: Academic Holiday Calendar
School-wide calendar of vacations, festivals, and gazetted holidays.

#### Features & Layout:
- Academic Year Selector (e.g., `2026 – 2027`).
- Card list categorized by month:
  - Holiday Name (e.g., *Eid-ul-Fitr*, *Diwali*, *Winter Vacation*, *Independence Day*).
  - Date Range (e.g., `24 Dec 2026 – 02 Jan 2027`).
  - Duration Badge: `10 Days Vacation` / `1 Day Gazetted`.
  - Icon theme corresponding to cultural festivals, national events, or seasonal breaks.

---

## 5. Student & Parent Portal Screens

```
┌────────────────────────────────────────────────────────┐
│  ⭐ STAR PUBLIC SCHOOL              [ (👤) Profile ]   │
│  AAYAN AHMAD                                           │
│  [ 🛡️ Student: Class 10 - A ]                           │
├────────────────────────────────────────────────────────┤
│  [ Home ]  [ Attendance ▼ ]  [ Fees ]  [ Results ]     │
└────────────────────────────────────────────────────────┘
```

### 5.1 Student Header & Profile Switcher
- Star Public School crest and student name.
- Class and section pill: `Class 10 - A`.
- Top-right Avatar circle displaying student profile photo with online status dot.
- Tapping the avatar navigates directly to the comprehensive **Student Profile & ID Card** page.

---

### 5.2 Screen 1: Student Dashboard (Home)
The primary overview for students and their parents.

#### Key Sections:
1. **Student Welcome Card:**
   - Greeting: *"Welcome back, Aayan!"*
   - Academic Session: `2026 – 2027`.
   - Today's Attendance Pill: `Present Today ✅` or `Absent ❌`.
2. **Key Metric Summary Cards (3 Columns):**
   - **Attendance Rate:** e.g., `94.2%` (Green highlight).
   - **Days Present:** e.g., `146 Days`.
   - **Fee Status:** e.g., `All Clear ✅` or `Pending Due: ₹1,200`.
3. **Quick Action Hub:**
   - `[ 📅 Attendance Calendar ]`
   - `[ 💳 Fee Dashboard ]`
   - `[ 🏆 Term Results ]`
   - `[ 📝 Apply Leave ]`
   - `[ 🗓️ Holiday List ]`
4. **Recent School Notices & Circulars Banner:**
   - Latest notice title, date, and "Read More" trigger.

---

### 5.3 Screen 2: Student Attendance Record & Calendar
Interactive monthly visual calendar for tracking daily presence.

#### Key Features:
1. **Month-by-Month View:**
   - Navigation arrows `< Previous Month | Next Month >`.
2. **Color-Coded Calendar Grid:**
   - 🟢 **Green Circle:** Present.
   - 🔴 **Red Circle:** Absent.
   - 🟡 **Yellow Circle:** Late Arrival.
   - 🔵 **Blue / Grey Circle:** School Holiday / Sunday.
3. **Monthly Breakdown:**
   - Total Working Days: 24
   - Present: 22
   - Absent: 2
   - Monthly Attendance Rate: `91.6%`.

---

### 5.4 Screen 3: Student Leave Application & Tracking
Empowers parents to apply for student leave directly from the mobile app.

#### Key Features:
1. **Leave Application Form:**
   - Category Selector: `Medical / Illness`, `Family Event / Urgent Work`, `Out of Station`, `Other`.
   - Date Pickers: Start Date and End Date (auto-calculates number of days).
   - Reason Details: Text area for parent's message.
   - Supporting Document Attachment: Ability to upload doctor's prescription or note.
   - `Submit Leave Application` button.
2. **My Leave Applications Status:**
   - History card displaying:
     - Applied Date & Leave Duration.
     - Reason excerpt.
     - **Status Badge:** `Pending Review` (Amber), `Approved by Principal` (Green), `Rejected` (Red).
     - Teacher / Principal remarks note.

---

### 5.5 Screen 4: Student Fee Management Dashboard
Comprehensive financial ledger keeping parents informed about fee dues and receipts.

#### Key Features:
1. **Fee Overview Banner:**
   - **Total Annual Fee:** e.g., `₹24,000`.
   - **Paid to Date:** e.g., `₹18,000`.
   - **Current Outstanding Due:** e.g., `₹6,000` (Highlighted in Amber/Red).
   - Upcoming Due Date countdown: *"Due in 14 days"*.
2. **Fee Breakdown by Head:**
   - Tuition Fee, Exam Fee, Transport/Bus Fee, Computer & Science Lab Fee, Annual Charges.
3. **Payment History & Receipts Ledger:**
   - Chronological table of previous payments.
   - Receipt Number (e.g., `REC-2026-0891`).
   - Payment Date & Payment Mode (Online, Cash, Cheque).
   - Amount Paid.
   - `[ 📄 View / Download Receipt ]` PDF button.

---

### 5.6 Screen 5: Examination Results & Digital Report Card
Digital report card presenting term-wise academic performance.

#### Key Features:
1. **Term Selector Tabs:**
   - `[ First Term ]` | `[ Second Term ]` | `[ Annual Exam ]`.
2. **Performance Scorecard Hero:**
   - Total Marks Obtained / Maximum Marks (e.g., `442 / 500`).
   - Overall Percentage: `88.4%`.
   - Class Rank: `3rd in Class 10-A`.
   - Final Result Pill: `PASSED WITH DISTINCTION (A+)`.
3. **Subject-wise Marks Table:**
   - Columns: Subject, Max Marks, Pass Marks, Obtained Marks, Grade.
   - Subjects covered: English, Hindi, Mathematics, Science, Social Science, Urdu/Sanskrit.
4. **Teacher Remarks & Behavioral Assessment:**
   - Class Teacher's evaluation of student conduct, discipline, and participation.

---

### 5.7 Screen 6: Student Profile & ID Card View
The student's official digital identity card within the school ecosystem.

#### Key Features:
1. **Digital Student ID Card:**
   - School Logo and Title Header.
   - High-resolution Student Photo.
   - Full Name: `Aayan Ahmad`.
   - Roll Number, Admission Number, Class & Section.
   - Academic Year: `2026 – 2027`.
2. **Detailed Information Blocks:**
   - **Personal Details:** Date of Birth, Gender, Blood Group.
   - **Family & Guardian:** Father's Name, Mother's Name, Primary Mobile, Home Address.
   - **Emergency Contact:** Registered emergency phone number.
3. **Security & App Actions:**
   - `[ 🔒 Change Password ]` button.
   - Links to Privacy Policy, Terms of Service, and School Office Support.
   - `[ 🚪 Logout from SPS Mobile ]` button.

---

### 5.8 Screen 7: School Notifications & Circulars Center
Central hub for official school broadcasts and push notifications.

#### Key Features:
- Filter Chips: `All`, `Circulars`, `Exams`, `Holidays`, `Fees`.
- Notification Card:
  - Category Icon & Tag.
  - Notice Title & Publication Timestamp.
  - Full Message Body.
  - Unread Blue Dot indicator.

---

## 6. Design Patterns & UI Component Catalog

| Component | Visual Specification | Props / Variations |
| :--- | :--- | :--- |
| **`StitchMetricCard`** | White card, soft border `#e2e8f0`, colored accent pill, large bold numeric metric (22px), muted subtitle label (12px). | `label`, `value`, `tone` (`primary`, `success`, `danger`, `warning`), `icon` |
| **`SectionTabsBar`** | Horizontally scrollable pill bar, active item has Royal Blue fill `#2563eb` with white text & icon; inactive has grey text `#4b5563`. | `tabs`, `activeTab`, `onTabChange` |
| **`StatusPill`** | Rounded capsule (`borderRadius: 9999`), 10px bold text, colored background tint and matching text. | `status` (`present`, `absent`, `late`, `pending`, `approved`, `rejected`) |
| **`AttendanceMarker`** | Full-width student row, left avatar circle, center roll & name, right 3-segmented status toggle buttons (`P`, `A`, `L`). | `students`, `statuses`, `date`, `onStatusChange`, `onSave` |
| **`Notice`** | Full-width rounded card with left colored indicator stripe and leading icon. | `tone` (`info`, `success`, `error`, `warning`), `text` |
| **`EmptyState`** | Centered layout with muted vector icon, soft heading, descriptive text, and optional retry action button. | `title`, `description`, `actionLabel`, `onAction` |

---

## 7. Over-The-Air (OTA) Updates & Offline Resilience

1. **Zero-Downtime EAS Update:**
   - Configured with `expo-updates` runtime version policy `appVersion`.
   - Updates publish directly via GitHub Actions CI/CD to the EAS `production` channel on `git push`.
   - Mobile users receive instant updates on app launch without needing to reinstall or wait for Play Store review.
2. **Offline Data Caching:**
   - Student rosters, recent attendance records, and holiday calendars are cached in `@react-native-async-storage/async-storage`.
   - When offline, cached rosters remain accessible; attendance markers queue locally and prompt automatic sync once connectivity is restored.
3. **Hardware & Permission Graceful Handling:**
   - Location (GPS) permission gracefully prompts the user with the institutional necessity explanation before opening system settings if denied.

---

*Document compiled and maintained for Star Public School (SPS) Digital Ecosystem.*
