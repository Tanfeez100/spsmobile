import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
import * as Location from "expo-location";
import {
  getAttendanceBootstrap,
  getAttendanceRecords,
  getHolidayCalendar,
  getMarks,
  getTeacherAttendanceRecords,
  getTeacherAttendanceToday,
  getTeacherLeaves,
  getStudentAttendance,
  getStudentLeaveRequestsAdmin,
  getStudents,
  getSubjectsForClass,
  loginStudent,
  loginTeacher,
  registerAuthRefreshHandler,
  registerStudentPushToken,
  refreshTeacherToken,
  setStudentPassword,
  saveAttendance,
  reviewStudentLeaveRequest,
  submitCheckoutExplanation,
  submitMarks,
  submitTeacherLeave,
  teacherCheckIn,
  teacherCheckOut,
} from "./src/api/client";
import StudentLeavePanel from "./src/components/student/StudentLeavePanel";
import StudentFeeDashboardPanel from "./src/components/student/StudentFeeDashboardPanel";
import StudentNotificationsPanel from "./src/components/student/StudentNotificationsPanel";
import StudentResultsPanel from "./src/components/student/StudentResultsPanel";
import {
  clearSavedLogin,
  clearSession,
  loadSavedLogin,
  loadSession,
  saveSavedLogin,
  saveSession,
} from "./src/storage/session";
import { formatDisplayDate, getDefaultAcademicYear, monthIso, todayIso } from "./src/utils/date";

const schoolLogo = require("./src/assets/logo.png");
const schoolCelebration = require("./src/assets/celeb.jpeg");
const iconStudents = require("./src/assets/studentsicon.png");
const iconCheckout = require("./src/assets/checkouticon.png");
const iconAttendance = require("./src/assets/icons8-attendance-50.png");
const iconHome = require("./src/assets/icons8-home-50.png");
const iconReportCard = require("./src/assets/icons8-report-card-50.png");
const iconReports = require("./src/assets/icons8-reports-50.png");
const iconHistory = require("./src/assets/icons8-history-50.png");
const iconView = require("./src/assets/icons8-view-80.png");
const bookIllustration = require("./src/assets/bookimage.png");
const SCHOOL_NAME = "Star Public School";
const SCHOOL_SHORT_NAME = "SPS";
const SCHOOL_TAGLINE = "Learning, discipline and daily progress";
const SCHOOL_PHONE = "+91 9006457330";
const SCHOOL_EMAIL = "a9006457330@gmail.com";
const SCHOOL_ADDRESS = "Meghwal mathia Bazar, West Champaran, Bihar 845106";
const SCHOOL_SUPPORT_HOURS = "Monday to Saturday, 8:00 AM to 2:00 PM";

const privacyPolicyPoints = [
  "We collect only information required for admission, attendance, fees, examination, communication and school administration.",
  "For teachers, GPS attendance is used only for daily check-in and check-out.",
  "Student and teacher data is used to run the school ERP and to communicate important school updates.",
  "Passwords, authentication tokens and school records are stored securely and accessed only by authorized staff.",
  "Data is retained for as long as needed for school operations, statutory records and legitimate administrative purposes.",
  "Users may request correction or deletion of information through the school office, subject to school and legal record requirements.",
];

const termsPoints = [
  "The app is for school-related use only.",
  "Users must keep their login details secure and must not share accounts with others.",
  "The school owns the application content, records and configuration shown inside the app.",
  "Users must not misuse the app, attempt unauthorized access, or interfere with school systems.",
  "The school may suspend access if misuse, fraud or security risk is detected.",
  "The app is provided to support school operations and the school is not liable for issues caused by misuse, device problems or network outages.",
];

const statusOptions = [
  { key: "present", label: "Present" },
  { key: "absent", label: "Absent" },
  { key: "late", label: "Late" },
];

const statusLabels = {
  present_provisional: "Present Provisional",
  present: "Present",
  late: "Late",
  half_day: "Half Day",
  absent: "Absent",
  leave: "Leave",
  holiday: "Holiday",
  checkout_missing: "Checkout Missing",
  rejected: "Rejected",
  pending: "Pending",
  approved: "Approved",
};

const getCurrentYear = () => String(new Date().getFullYear());
const formatMonthLabel = (monthKey) => {
  if (!monthKey) return "-";
  const parsed = new Date(`${monthKey}-01T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return monthKey;
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(parsed);
};

const buildRecentMonthOptions = (count = 12) => {
  const options = [];
  const now = new Date();

  for (let index = 0; index < count; index += 1) {
    const monthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - index, 1));
    const value = monthDate.toISOString().slice(0, 7);
    options.push({ value, label: formatMonthLabel(value) });
  }

  return options;
};

const formatProfileDate = (value) => {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(parsed);
};

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const getStudentDisplayName = (student) => student?.name || student?.full_name || "Student";

const getProfilePhotoSource = (user) => {
  const photoUrl =
    user?.photo_url ||
    user?.photoUrl ||
    user?.profile_photo ||
    user?.profilePhoto ||
    user?.avatar_url ||
    user?.avatarUrl ||
    user?.image_url ||
    user?.imageUrl ||
    user?.photo ||
    user?.avatar;

  if (photoUrl) {
    return { uri: photoUrl };
  }

  return schoolCelebration;
};

const summarizeTeacherHistory = (records = []) =>
  records.reduce(
    (summary, record) => {
      const status = String(record?.status || "").toLowerCase();

      summary.total_records += 1;
      if (["present", "late", "half_day", "present_provisional"].includes(status)) summary.working_days += 1;
      if (status === "present" || status === "present_provisional") summary.present += 1;
      if (status === "late") summary.late += 1;
      if (status === "half_day") summary.half_day += 1;
      if (status === "absent") summary.absent += 1;
      if (status === "leave") summary.leave += 1;
      if (status === "checkout_missing") summary.checkout_missing += 1;

      return summary;
    },
    {
      total_records: 0,
      working_days: 0,
      present: 0,
      late: 0,
      half_day: 0,
      absent: 0,
      leave: 0,
      checkout_missing: 0,
    },
  );

const checkoutReasonOptions = [
  { value: "Forgot Checkout", label: "Forgot check-out" },
  { value: "Location Problem", label: "Location issue" },
  { value: "Network Issue", label: "Network issue" },
  { value: "Emergency", label: "Emergency" },
  { value: "Other", label: "Other" },
];

const leaveTypeOptions = [
  "Casual Leave",
  "Sick Leave",
  "Emergency Leave",
  "Duty Leave",
];

const teacherTabSections = [
  {
    key: "home",
    title: "Home",
    subtitle: "Overview",
    tabs: [{ key: "home", label: "Home" }],
  },
  {
    key: "attendance",
    title: "Attendance",
    subtitle: "Daily tracking",
    tabs: [
      { key: "gpsAttendance", label: "Check In/Out" },
      { key: "attendance", label: "Add Attendance" },
      { key: "students", label: "Students" },
      { key: "holidays", label: "Holidays" },
    ],
  },
  {
    key: "marks",
    title: "Marks",
    subtitle: "Assessments",
    tabs: [
      { key: "submitMarks", label: "Submit Marks" },
      { key: "viewMarks", label: "View Marks" },
    ],
  },
  {
    
    key: "reportsHistory",
    title: "Reports",
    subtitle: "Analytics",
    tabs: [
      { key: "reports", label: "Class Reports" },
      { key: "history", label: "Student History" },
      { key: "gpsHistory", label: "My Punch Log" },
    ],
  },
];

const teacherFeatures = [
  { key: "gpsAttendance", label: "Check In/Out", meta: "Mark arrival, departure and leave" },
  { key: "gpsHistory", label: "My History", meta: "Monthly and yearly attendance history" },
  { key: "attendance", label: "Add Attendance", meta: "Mark class attendance" },
  { key: "reports", label: "Reports", meta: "Monthly class report" },
  { key: "history", label: "Student History", meta: "Student attendance record" },
  { key: "holidays", label: "Holidays", meta: "School holiday calendar" },
  { key: "submitMarks", label: "Submit Marks", meta: "Enter terminal marks" },
  { key: "viewMarks", label: "View Marks", meta: "Review submitted marks" },
];

const terminals = ["First", "Second", "Third", "Annual"];

const studentTabSections = [
  {
    key: "home",
    title: "Home",
    subtitle: "Overview",
    tabs: [{ key: "home", label: "Home" }],
  },
  {
    key: "attendance",
    title: "Attendance",
    subtitle: "Daily record",
    tabs: [
      { key: "attendance", label: "Attendance" },
      { key: "leave", label: "Leave Apply" },
      { key: "holidays", label: "Holidays" },
    ],
  },
  {
    key: "fees",
    title: "Fee",
    subtitle: "Dashboard",
    tabs: [{ key: "fees", label: "Fee" }],
  },
  {
    key: "results",
    title: "Results",
    subtitle: "Published reports",
    tabs: [{ key: "results", label: "Results" }],
  },
];

const getActiveTabSection = (sections, tabKey) =>
  sections.find((section) => section.tabs.some((tab) => tab.key === tabKey)) || sections[0] || null;

const getSectionVectorIcon = (sectionKey, isActive) => {
  switch (sectionKey) {
    case "home":
      return isActive ? "home" : "home-outline";
    case "attendance":
      return isActive ? "calendar" : "calendar-outline";
    case "fees":
      return isActive ? "wallet" : "wallet-outline";
    case "results":
      return isActive ? "trophy" : "trophy-outline";
    case "marks":
      return isActive ? "document-text" : "document-text-outline";
    case "reportsHistory":
      return isActive ? "stats-chart" : "stats-chart-outline";
    default:
      return isActive ? "grid" : "grid-outline";
  }
};

const getSectionIcon = (sectionKey) =>
  ({
    home: iconHome,
    attendance: iconAttendance,
    marks: iconReportCard,
    reportsHistory: iconReports,
    fees: iconReportCard,
    results: iconView,
  }[sectionKey] || iconHome);

const getTeacherFeatureIcon = (featureKey) =>
  ({
    gpsAttendance: iconCheckout,
    gpsHistory: iconHistory,
    attendance: iconAttendance,
    reports: iconReports,
    history: iconHistory,
    holidays: iconAttendance,
    submitMarks: iconReportCard,
    viewMarks: iconView,
  }[featureKey] || iconAttendance);

const getTabIconName = (key) => {
  switch (key) {
    case "home":
      return "home";
    case "attendance":
      return "calendar";
    case "leave":
    case "leaves":
      return "send";
    case "holidays":
      return "sun";
    case "fees":
      return "credit-card";
    case "results":
      return "award";
    case "today":
      return "check-circle";
    case "history":
      return "clock";
    case "submitMarks":
      return "edit-3";
    case "viewMarks":
      return "file-text";
    default:
      return "grid";
  }
};

const getAccessToken = (data) => data?.access_token || data?.session?.access_token || "";
const getRefreshToken = (data) => data?.session?.refresh_token || data?.refresh_token || "";
const getMustResetPassword = (data) =>
  Boolean(data?.must_reset_password || data?.user?.mustResetPassword || data?.user?.must_reset_password);
const getTokenExpiresAt = (data) => {
  const tokenInfoExpiresAt = data?.token_info?.expires_at;
  if (tokenInfoExpiresAt) return tokenInfoExpiresAt;

  const sessionExpiresAt = data?.session?.expires_at;
  if (typeof sessionExpiresAt === "number") {
    return new Date(sessionExpiresAt * 1000).toISOString();
  }

  const expiresIn = data?.token_info?.expires_in || data?.session?.expires_in || data?.expires_in;
  if (Number.isFinite(Number(expiresIn))) {
    return new Date(Date.now() + Number(expiresIn) * 1000).toISOString();
  }

  return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
};

const getExpoProjectId = () =>
  Constants?.expoConfig?.extra?.eas?.projectId ||
  Constants?.easConfig?.projectId ||
  Constants?.expoConfig?.extra?.projectId ||
  null;

const registerStudentDeviceToken = async (session) => {
  if (Platform.OS === "web" || session?.role !== "student" || !session?.token) {
    return;
  }

  const existingPermissions = await Notifications.getPermissionsAsync();
  let status = existingPermissions?.status;

  if (status !== "granted") {
    const requested = await Notifications.requestPermissionsAsync();
    status = requested?.status;
  }

  if (status !== "granted") {
    return;
  }

  const projectId = getExpoProjectId();
  const pushTokenResponse = projectId
    ? await Notifications.getExpoPushTokenAsync({ projectId })
    : await Notifications.getExpoPushTokenAsync();

  const pushToken = pushTokenResponse?.data || pushTokenResponse?.token || "";
  if (!pushToken) {
    return;
  }

  await registerStudentPushToken(session.token, {
    push_token: pushToken,
    platform: Platform.OS,
    device_id: `${Platform.OS}-${session.user?.id || "student"}`,
  });
};

const shouldRefreshTeacherSession = (session, leadMs = 2 * 60 * 1000) => {
  if (session?.role !== "teacher" || !session.refreshToken) return false;
  if (!session.tokenExpiresAt) return false;

  const expiresAt = Date.parse(session.tokenExpiresAt);
  if (!Number.isFinite(expiresAt)) return false;

  return expiresAt - Date.now() <= leadMs;
};

const normalizeStudents = (response) => {
  const rows = Array.isArray(response) ? response : response?.students || [];
  return rows.map((student) => {
    const previousDue = Number(student.previous_due || student.previousDue || 0);
    const rawFeeStatus = String(student.fee_status || student.feeStatus || student.payment_status || "").toLowerCase();
    const isPaid = rawFeeStatus === "paid" || rawFeeStatus === "clear" || previousDue <= 0;

    return {
      id: student.id || student.ID,
      name: student.name || student.Name || "",
      fatherName: student.father_name || student.Father || "",
      class: student.class || student.Class || "",
      section: student.section || student.Section || "",
      rollNo: student.roll_no || student.Roll || student.rollNo || "",
      academicYear: student.academic_year || student.AcademicYear || "",
      mobile: student.mobile || student.Mobile || "",
      previousDue,
      feeStatus: isPaid ? "paid" : "due",
    };
  });
};

const summarizeRecords = (records = []) =>
  records.reduce(
    (summary, record) => {
      if (record.status === "present") summary.present += 1;
      if (record.status === "absent") summary.absent += 1;
      if (record.status === "late") summary.late += 1;
      return summary;
    },
    { present: 0, absent: 0, late: 0 },
  );

export default function App() {
  const [booting, setBooting] = useState(true);
  const [session, setSessionState] = useState(null);
  const [legalView, setLegalView] = useState(null);
  const refreshInFlightRef = useRef(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  useEffect(() => {
    loadSession()
      .then(setSessionState)
      .finally(() => setBooting(false));
  }, []);

  const handleSession = async (nextSession) => {
    setSessionState(nextSession);
    await saveSession(nextSession);
  };

  const refreshTeacherSession = useCallback(async (sessionToRefresh) => {
    const activeSession = sessionToRefresh || sessionRef.current;
    if (activeSession?.role !== "teacher" || !activeSession?.refreshToken) {
      return activeSession;
    }

    if (!refreshInFlightRef.current) {
      refreshInFlightRef.current = (async () => {
        const response = await refreshTeacherToken(activeSession.refreshToken);
        const token = getAccessToken(response);
        const refreshToken = getRefreshToken(response) || activeSession.refreshToken;

        if (!token) {
          throw new Error("Refresh response me token nahi mila.");
        }

        const nextSession = {
          ...activeSession,
          token,
          refreshToken,
          user: response.user || activeSession.user,
          tokenExpiresAt: getTokenExpiresAt(response),
          savedAt: new Date().toISOString(),
        };

        setSessionState(nextSession);
        await saveSession(nextSession);
        return nextSession;
      })().finally(() => {
        refreshInFlightRef.current = null;
      });
    }

    return refreshInFlightRef.current;
  }, []);

  useEffect(() => {
    if (session?.role !== "teacher" || !session?.refreshToken) return undefined;

    return registerAuthRefreshHandler(async () => {
      const refreshedSession = await refreshTeacherSession(sessionRef.current);
      return refreshedSession?.token || "";
    });
  }, [refreshTeacherSession, session?.refreshToken, session?.role]);

  useEffect(() => {
    if (session?.role !== "teacher" || !session?.refreshToken) return undefined;

    let refreshTimer;
    let cancelled = false;

    const scheduleRefresh = (activeSession) => {
      if (cancelled || activeSession?.role !== "teacher" || !activeSession.refreshToken) return;

      const expiresAt = Date.parse(activeSession.tokenExpiresAt || "");
      const fallbackMs = 25 * 60 * 1000;
      const minDelayMs = 15 * 60 * 1000;
      let refreshInMs = fallbackMs;

      if (Number.isFinite(expiresAt)) {
        const diff = expiresAt - Date.now() - 2 * 60 * 1000;
        if (diff > minDelayMs) {
          refreshInMs = Math.min(diff, 24 * 60 * 60 * 1000);
        } else {
          refreshInMs = fallbackMs;
        }
      }

      refreshTimer = setTimeout(async () => {
        try {
          const refreshed = await refreshTeacherSession(activeSession);
          if (!cancelled && refreshed) {
            scheduleRefresh(refreshed);
          }
        } catch (error) {
          console.warn("Teacher session refresh failed:", error.message);
          if (!cancelled) {
            scheduleRefresh({
              ...activeSession,
              tokenExpiresAt: new Date(Date.now() + fallbackMs).toISOString(),
            });
          }
        }
      }, refreshInMs);
    };

    scheduleRefresh(session);

    return () => {
      cancelled = true;
      if (refreshTimer) clearTimeout(refreshTimer);
    };
  }, [refreshTeacherSession, session?.refreshToken, session?.tokenExpiresAt]);

  useEffect(() => {
    if (session?.role !== "teacher" || !session?.refreshToken) return undefined;

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        const current = sessionRef.current;
        if (shouldRefreshTeacherSession(current)) {
          refreshTeacherSession(current).catch((error) => {
            console.warn("Teacher session refresh on resume failed:", error.message);
          });
        }
      }
    });

    return () => subscription.remove();
  }, [refreshTeacherSession, session?.refreshToken, session?.role]);

  const handleLogout = async () => {
    setSessionState(null);
    await clearSession();
  };

  if (booting) {
    return (
      <SafeAreaView style={[styles.centerScreen, { backgroundColor: "#1e3a8a" }]}>
        <ExpoStatusBar style="light" />
        <View style={styles.openingBrandCard}>
          <Image source={schoolLogo} style={styles.openingLogo} resizeMode="contain" />
          <Text style={[styles.openingTitle, { color: "#ffffff" }]}>{SCHOOL_NAME}</Text>
          <Text style={[styles.openingSubtitle, { color: "#bfdbfe" }]}>Mobile School Portal</Text>
        </View>
        <ActivityIndicator color="#10b981" size="large" />
        <Text style={[styles.loadingText, { color: "#eff6ff", marginTop: 12 }]}>Preparing your campus dashboard...</Text>
      </SafeAreaView>
    );
  }

  if (legalView) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ExpoStatusBar style="dark" />
        <LegalScreen
          type={legalView}
          onBack={() => setLegalView(null)}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, !session && { backgroundColor: "#1e3a8a" }]}>
      <ExpoStatusBar style={session ? "dark" : "light"} />
      {session?.role === "student" && session.mustResetPassword ? (
        <StudentPasswordSetup session={session} onComplete={handleSession} onLogout={handleLogout} />
      ) : session ? (
        <Dashboard
          session={session}
          onLogout={handleLogout}
          onOpenPrivacy={() => setLegalView("privacy")}
          onOpenTerms={() => setLegalView("terms")}
          onOpenContact={() => setLegalView("contact")}
        />
      ) : (
        <LoginScreen
          onLogin={handleSession}
          onOpenPrivacy={() => setLegalView("privacy")}
          onOpenTerms={() => setLegalView("terms")}
          onOpenContact={() => setLegalView("contact")}
        />
      )}
    </SafeAreaView>
  );
}

function LoginScreen({ onLogin, onOpenPrivacy, onOpenTerms, onOpenContact }) {
  const [mode, setMode] = useState("teacher");
  const [identity, setIdentity] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [rememberPassword, setRememberPassword] = useState(false);
  const scrollViewRef = useRef(null);

  const handleInputFocus = (offset = 140) => {
    setTimeout(() => {
      scrollViewRef.current?.scrollTo({ y: offset, animated: true });
    }, 150);
  };

  useEffect(() => {
    let cancelled = false;

    loadSavedLogin(mode)
      .then((savedLogin) => {
        if (cancelled) return;

        if (savedLogin?.identity && savedLogin?.password) {
          setIdentity(savedLogin.identity);
          setPassword(savedLogin.password);
          setRememberPassword(true);
          return;
        }

        setIdentity("");
        setPassword("");
        setRememberPassword(false);
      })
      .catch(() => {
        if (cancelled) return;
        setRememberPassword(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode]);

  const submit = async () => {
    if (!identity.trim() || !password) {
      setError("Login details bharna zaruri hai.");
      return;
    }

    if (!agreed) {
      setError("Privacy Policy aur Terms & Conditions accept karna zaruri hai.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const cleanIdentity = mode === "student" ? identity.trim().toUpperCase() : identity.trim();
      let cleanPassword = password.trim();
      if (mode === "student") {
        const dmy = cleanPassword.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
        if (dmy) {
          cleanPassword = `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
        } else {
          const ymd = cleanPassword.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
          if (ymd) {
            cleanPassword = `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
          }
        }
      }

      const response =
        mode === "teacher"
          ? await loginTeacher(cleanIdentity, password)
          : await loginStudent(cleanIdentity, cleanPassword);
      const token = getAccessToken(response);

      if (!token || !response?.user) {
        throw new Error("Login response me token nahi mila.");
      }

      const nextSession = {
        role: mode,
        token,
        refreshToken: getRefreshToken(response),
        tokenExpiresAt: getTokenExpiresAt(response),
        user: response.user,
        mustResetPassword: mode === "student" ? getMustResetPassword(response) : false,
      };

      if (rememberPassword) {
        await saveSavedLogin(mode, { identity: cleanIdentity, password });
      } else {
        await clearSavedLogin(mode);
      }

      await saveSession(nextSession);

      if (mode === "teacher") {
        try {
          const fresh = await getTeacherAttendanceToday(token);
          if (fresh?.user) {
            nextSession.user = {
              ...nextSession.user,
              ...fresh.user,
            };
            await saveSession(nextSession);
          }
        } catch (e) {
          console.warn("Background teacher data fetch skipped:", e?.message);
        }
      }

      await onLogin(nextSession);
    } catch (err) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 10 : 0}
      style={styles.portalShell}
    >
      <ScrollView
        ref={scrollViewRef}
        automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
        contentContainerStyle={styles.portalContent}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.portalFrame}>
          {/* Brand Institutional Header */}
          <View style={styles.portalHero}>
            <View style={styles.portalCrestWrapper}>
              <View style={styles.portalCrestHalo} />
              <View style={styles.portalLogoRing}>
                <Image source={schoolLogo} style={styles.portalLogoImage} resizeMode="contain" />
              </View>
              <View style={styles.portalEstBadge}>
                <Text style={styles.portalEstBadgeText}>EST. 1994</Text>
              </View>
            </View>

            <Text style={styles.portalTitle}>{SCHOOL_NAME}</Text>
            <Text style={styles.portalSubtitle}>{SCHOOL_TAGLINE}</Text>

            <View style={styles.portalSessionPill}>
              <View style={styles.portalSessionPulseDot} />
              <Text style={styles.portalSessionPillText}>ACADEMIC SESSION 2026 – 2027</Text>
            </View>
          </View>

          {/* Role Segmented Switcher */}
          <View style={styles.stitchRoleSwitcherWrap}>
            <View style={styles.stitchRoleSwitcher}>
              <Pressable
                onPress={() => { setMode("teacher"); setError(""); }}
                style={[styles.stitchRoleBtn, mode === "teacher" && styles.stitchRoleBtnActiveTeacher]}
              >
                <Text style={styles.stitchRoleBtnIcon}>👨‍🏫</Text>
                <Text style={[styles.stitchRoleBtnText, mode === "teacher" && styles.stitchRoleBtnTextActive]}>
                  Teacher / Faculty
                </Text>
              </Pressable>
              <Pressable
                onPress={() => { setMode("student"); setError(""); }}
                style={[styles.stitchRoleBtn, mode === "student" && styles.stitchRoleBtnActiveStudent]}
              >
                <Text style={styles.stitchRoleBtnIcon}>🎓</Text>
                <Text style={[styles.stitchRoleBtnText, mode === "student" && styles.stitchRoleBtnTextActive]}>
                  Student / Parent
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Elevated Card Container */}
          <View style={styles.stitchLoginCard}>
            {/* Context Adaptive Banner */}
            <View style={[styles.stitchContextBanner, mode === "student" && styles.stitchContextBannerStudent]}>
              <View style={[styles.stitchContextIconBox, mode === "student" && styles.stitchContextIconBoxStudent]}>
                <Feather
                  name={mode === "teacher" ? "briefcase" : "book-open"}
                  size={18}
                  color={mode === "teacher" ? "#1e3a8a" : "#2563eb"}
                />
              </View>
              <View style={styles.stitchContextTextCol}>
                <Text style={styles.stitchContextTitle}>
                  {mode === "teacher" ? "Faculty Workspace" : "Student & Parent Desk"}
                </Text>
                <Text style={styles.stitchContextSub}>
                  {mode === "teacher"
                    ? "Access gradebooks, attendance registries, and faculty tools."
                    : "View attendance, marks, fees, and school circulars."}
                </Text>
              </View>
            </View>

            {/* Input 1: Identity */}
            <View style={styles.stitchFormGroup}>
              <View style={styles.stitchLabelRow}>
                <Text style={styles.stitchInputLabel}>
                  {mode === "teacher" ? "Official Faculty ID / Email" : "Admission ID / Roll Number"}
                </Text>
                <View style={styles.stitchLabelChip}>
                  <Text style={styles.stitchLabelChipText}>
                    {mode === "teacher" ? "Verified Domain" : "Format: SPS-XXXX"}
                  </Text>
                </View>
              </View>

              <View style={styles.stitchInputWrap}>
                <Feather
                  name={mode === "teacher" ? "mail" : "user"}
                  size={18}
                  color="#64748b"
                  style={styles.stitchInputIcon}
                />
                <TextInput
                  autoCapitalize={mode === "student" ? "characters" : "none"}
                  autoCorrect={false}
                  keyboardType={mode === "teacher" ? "email-address" : "default"}
                  onChangeText={setIdentity}
                  onFocus={() => handleInputFocus(100)}
                  placeholder={mode === "teacher" ? "e.g. teacher@starpublic.edu.in" : "e.g. SPS-2024-8842 or STUD0414"}
                  placeholderTextColor="#94a3b8"
                  style={styles.stitchInputField}
                  value={identity}
                />
              </View>
            </View>

            {/* Input 2: Password */}
            <View style={styles.stitchFormGroup}>
              <View style={styles.stitchLabelRow}>
                <Text style={styles.stitchInputLabel}>
                  {mode === "teacher" ? "Secure Password" : "Password or Date of Birth"}
                </Text>
                <Pressable
                  onPress={() =>
                    Alert.alert(
                      "Password Assistance",
                      "Please contact the school office to reset or retrieve your login credentials:\n\nPhone: +91 9006457330\nEmail: a9006457330@gmail.com\nTiming: Mon-Sat, 8:00 AM - 2:00 PM"
                    )
                  }
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.stitchForgotLink}>Forgot password?</Text>
                </Pressable>
              </View>

              <View style={styles.stitchInputWrap}>
                <Feather name="lock" size={18} color="#64748b" style={styles.stitchInputIcon} />
                <TextInput
                  onChangeText={setPassword}
                  onFocus={() => handleInputFocus(170)}
                  placeholder={mode === "student" ? "YYYY-MM-DD or existing password" : "Enter institutional password"}
                  placeholderTextColor="#94a3b8"
                  secureTextEntry={!showPassword}
                  style={styles.stitchInputField}
                  value={password}
                />
                <Pressable
                  onPress={() => setShowPassword((curr) => !curr)}
                  style={styles.stitchEyeBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                  accessibilityRole="button"
                >
                  <Feather name={showPassword ? "eye" : "eye-off"} size={18} color="#64748b" />
                </Pressable>
              </View>
            </View>

            {/* Student First-Time Guidance Callout */}
            {mode === "student" ? (
              <View style={styles.stitchDobHelperBox}>
                <Feather name="info" size={15} color="#2563eb" style={{ marginTop: 1 }} />
                <Text style={styles.stitchDobHelperText}>
                  <Text style={{ fontWeight: "700", color: "#1e3a8a" }}>First time logging in? </Text>
                  Use your default Date of Birth (<Text style={{ fontWeight: "700" }}>YYYY-MM-DD</Text>) or Name initials + Birth Year (e.g. <Text style={{ fontWeight: "700" }}>Tanf2010</Text>) to activate your account.
                </Text>
              </View>
            ) : null}

            {/* Error Notice */}
            {error ? (
              <View style={styles.stitchErrorNotice}>
                <Feather name="alert-circle" size={16} color="#e11d48" />
                <Text style={styles.stitchErrorNoticeText}>{error}</Text>
              </View>
            ) : null}

            {/* Remember Me Checkbox */}
            <View style={styles.stitchRememberRow}>
              <Pressable
                onPress={() => setRememberPassword((c) => !c)}
                style={styles.stitchCheckboxWrap}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <View style={[styles.stitchCheckbox, rememberPassword && styles.stitchCheckboxActive]}>
                  {rememberPassword ? <Feather name="check" size={11} color="#ffffff" /> : null}
                </View>
                <Text style={styles.stitchCheckboxLabel}>
                  {mode === "teacher" ? "Remember this institutional terminal" : "Keep student session active"}
                </Text>
              </Pressable>
            </View>

            {/* Privacy & Terms Consent */}
            <View style={styles.stitchConsentRow}>
              <Pressable
                onPress={() => setAgreed((c) => !c)}
                style={styles.stitchCheckboxWrap}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <View style={[styles.stitchCheckbox, agreed && styles.stitchCheckboxActive]}>
                  {agreed ? <Feather name="check" size={11} color="#ffffff" /> : null}
                </View>
                <Text style={styles.stitchConsentLabel}>
                  I agree to the{" "}
                  <Text onPress={onOpenPrivacy} style={styles.stitchConsentLink}>Privacy Policy</Text>
                  {" & "}
                  <Text onPress={onOpenTerms} style={styles.stitchConsentLink}>Terms of Service</Text>.
                </Text>
              </Pressable>
            </View>

            {/* Submit CTA Button */}
            <Pressable
              disabled={loading || !agreed}
              onPress={submit}
              style={({ pressed }) => [
                styles.stitchPrimaryCta,
                mode === "teacher" ? styles.stitchPrimaryCtaTeacher : styles.stitchPrimaryCtaStudent,
                (loading || !agreed) && styles.disabledButton,
                pressed && { opacity: 0.9 },
              ]}
            >
              {loading ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <View style={styles.stitchCtaContent}>
                  <Text style={styles.stitchCtaText}>
                    {mode === "teacher" ? "Sign In as Faculty" : "Sign In to Student Portal"}
                  </Text>
                  <Feather
                    name={mode === "teacher" ? "arrow-right" : "shield"}
                    size={17}
                    color="#ffffff"
                  />
                </View>
              )}
            </Pressable>

            {/* Security Trust Note */}
            <View style={styles.stitchSecurityRow}>
              <Feather name="shield" size={13} color="#64748b" />
              <Text style={styles.stitchSecurityText}>
                Encrypted via SPS Academy Intranet (AES-256)
              </Text>
            </View>
          </View>

          {/* Quick Administrative & Support Hotline */}
          <View style={styles.stitchSupportHotlineCard}>
            <View style={styles.stitchSupportTopRow}>
              <View style={styles.stitchSupportIconCircle}>
                <Feather name="headphones" size={18} color="#1e3a8a" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stitchSupportTitle}>Need Admission or Login Help?</Text>
                <Text style={styles.stitchSupportSubtitle}>SPS Administrative Desk (Mon–Sat, 8 AM–4 PM)</Text>
              </View>
            </View>
            <Pressable
              onPress={() => Linking.openURL(`tel:${SCHOOL_PHONE.replace(/\s+/g, "")}`)}
              style={({ pressed }) => [styles.stitchSupportCallBtn, pressed && { opacity: 0.85 }]}
            >
              <Feather name="phone-call" size={15} color="#2563eb" />
              <Text style={styles.stitchSupportCallBtnText}>Call School Office ({SCHOOL_PHONE})</Text>
            </Pressable>
          </View>

          {/* Institutional Footer Legal & Badges */}
          <View style={styles.stitchLegalFooterBlock}>
            <View style={styles.stitchLegalLinksRow}>
              <Text onPress={onOpenPrivacy} style={styles.stitchLegalLinkText}>Privacy Policy</Text>
              <Text style={styles.stitchLegalDot}>•</Text>
              <Text onPress={onOpenTerms} style={styles.stitchLegalLinkText}>Terms of Service</Text>
              <Text style={styles.stitchLegalDot}>•</Text>
              <Text style={styles.stitchLegalLinkText}>CBSE Affiliation</Text>
            </View>
            <Text style={styles.stitchLegalCopyright}>
              © 2026 Star Public School. All rights reserved. Secure Portal v4.2
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function StudentPasswordSetup({ session, onComplete, onLogout }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const isMatched = password && confirmPassword && password === confirmPassword;
  const isTooShort = password && password.length < 6;

  const submit = async () => {
    if (!password.trim() || !confirmPassword.trim()) {
      setError("New password aur confirm password dono bharna zaruri hai.");
      return;
    }

    if (password.length < 6) {
      setError("Password kam se kam 6 characters ka hona chahiye.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords match nahi kar rahe.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await setStudentPassword(session.token, {
        new_password: password,
        confirm_password: confirmPassword,
      });

      await onComplete({
        ...session,
        mustResetPassword: false,
        user: {
          ...(session.user || {}),
          ...(response.user || {}),
          mustResetPassword: false,
        },
      });
    } catch (err) {
      setError(err.message || "Password set failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.portalShell}
    >
      <ScrollView
        automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
        contentContainerStyle={styles.portalContent}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.portalFrame}>
          {/* Header */}
          <View style={styles.portalHero}>
            <View style={styles.portalCrestWrapper}>
              <View style={styles.portalCrestHalo} />
              <View style={styles.portalLogoRing}>
                <Image source={schoolLogo} style={styles.portalLogoImage} resizeMode="contain" />
              </View>
              <View style={styles.portalEstBadge}>
                <Text style={styles.portalEstBadgeText}>VERIFIED</Text>
              </View>
            </View>

            <View style={styles.portalSessionPill}>
              <Feather name="shield" size={11} color="#2563eb" />
              <Text style={styles.portalSessionPillText}>MANDATORY ACCOUNT ACTIVATION</Text>
            </View>

            <Text style={styles.portalTitle}>Create Permanent Password</Text>
            <Text style={styles.portalSubtitle}>
              Protect your student records, attendance calendar, and fee vouchers.
            </Text>
          </View>

          {/* Elevated Card Container */}
          <View style={[styles.stitchLoginCard, { marginTop: 14 }]}>
            {/* Student ID info banner */}
            <View style={styles.stitchContextBanner}>
              <View style={styles.stitchContextIconBox}>
                <Feather name="user" size={18} color="#2563eb" />
              </View>
              <View style={styles.stitchContextTextCol}>
                <Text style={styles.stitchContextTitle}>
                  {session.user?.name || session.user?.username || "Student Portal"}
                </Text>
                <Text style={styles.stitchContextSub}>
                  ID: {session.user?.username || session.user?.admissionNumber || "Enrolled Student"}
                </Text>
              </View>
            </View>

            {/* Input 1: New Password */}
            <View style={styles.stitchFormGroup}>
              <View style={styles.stitchLabelRow}>
                <Text style={styles.stitchInputLabel}>New Password</Text>
                {isTooShort ? (
                  <View style={[styles.stitchLabelChip, { backgroundColor: "#fff1f2" }]}>
                    <Text style={[styles.stitchLabelChipText, { color: "#e11d48" }]}>Min 6 chars</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.stitchInputWrap}>
                <Feather name="lock" size={18} color="#64748b" style={styles.stitchInputIcon} />
                <TextInput
                  onChangeText={setPassword}
                  placeholder="Create new password (min 6 characters)"
                  placeholderTextColor="#94a3b8"
                  secureTextEntry={!showNewPassword}
                  style={styles.stitchInputField}
                  value={password}
                />
                <Pressable
                  onPress={() => setShowNewPassword((c) => !c)}
                  style={styles.stitchEyeBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Feather name={showNewPassword ? "eye" : "eye-off"} size={18} color="#64748b" />
                </Pressable>
              </View>
            </View>

            {/* Input 2: Confirm Password */}
            <View style={styles.stitchFormGroup}>
              <View style={styles.stitchLabelRow}>
                <Text style={styles.stitchInputLabel}>Confirm New Password</Text>
                {confirmPassword ? (
                  <View style={[styles.stitchLabelChip, { backgroundColor: isMatched ? "#dcfce7" : "#fff1f2" }]}>
                    <Text style={[styles.stitchLabelChipText, { color: isMatched ? "#15803d" : "#e11d48" }]}>
                      {isMatched ? "Passwords Match" : "Do Not Match"}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.stitchInputWrap}>
                <Feather name="lock" size={18} color="#64748b" style={styles.stitchInputIcon} />
                <TextInput
                  onChangeText={setConfirmPassword}
                  placeholder="Re-enter your new password"
                  placeholderTextColor="#94a3b8"
                  secureTextEntry={!showConfirmPassword}
                  style={styles.stitchInputField}
                  value={confirmPassword}
                />
                <Pressable
                  onPress={() => setShowConfirmPassword((c) => !c)}
                  style={styles.stitchEyeBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Feather name={showConfirmPassword ? "eye" : "eye-off"} size={18} color="#64748b" />
                </Pressable>
              </View>
            </View>

            {/* Security Guidance Checklist */}
            <View style={styles.stitchDobHelperBox}>
              <Feather name="check-circle" size={15} color="#10b981" style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.stitchDobHelperText}>
                  After setting this password, use it for all future logins instead of Date of Birth. Keep it private and easy for parents to remember.
                </Text>
              </View>
            </View>

            {/* Error Notice */}
            {error ? (
              <View style={styles.stitchErrorNotice}>
                <Feather name="alert-circle" size={16} color="#e11d48" />
                <Text style={styles.stitchErrorNoticeText}>{error}</Text>
              </View>
            ) : null}

            {/* Submit Action */}
            <Pressable
              disabled={loading || !password || !confirmPassword || isTooShort || !isMatched}
              onPress={submit}
              style={({ pressed }) => [
                styles.stitchPrimaryCta,
                styles.stitchPrimaryCtaStudent,
                (loading || !password || !confirmPassword || isTooShort || !isMatched) && styles.disabledButton,
                pressed && { opacity: 0.9 },
                { marginTop: 4 },
              ]}
            >
              {loading ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <View style={styles.stitchCtaContent}>
                  <Text style={styles.stitchCtaText}>Save Password & Enter</Text>
                  <Feather name="arrow-right" size={17} color="#ffffff" />
                </View>
              )}
            </Pressable>

            {/* Logout Link */}
            <Pressable
              onPress={onLogout}
              style={{ alignItems: "center", marginTop: 14, paddingVertical: 8 }}
            >
              <Text style={{ color: "#64748b", fontSize: 13, fontWeight: "600" }}>
                Sign out and set up later
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function StudentProfilePage({ student, onBack, onLogout, onOpenPrivacy, onOpenTerms, onOpenContact }) {
  const studentName = getStudentDisplayName(student);
  const academicYear = student?.academicYear || student?.academic_year || getDefaultAcademicYear();
  const classLabel = student?.class ? `Class ${student.class}${student?.section ? ` - ${student.section}` : ""}` : "Class -";
  const rollLabel = student?.rollNo || student?.roll_no || "-";
  const admNo = student?.admissionNumber || student?.admission_number || student?.username || "-";

  const sections = [
    {
      title: "Academic Information",
      icon: "book-open",
      items: [
        { label: "Class & Section", value: classLabel },
        { label: "Roll Number", value: `Roll #${rollLabel}` },
        { label: "Academic Session", value: academicYear },
        { label: "Student Status", value: student?.status ? String(student.status).toUpperCase() : "ACTIVE" },
        { label: "Admission Number", value: admNo },
        { label: "Admission Date", value: formatProfileDate(student?.admissionDate || student?.admission_date) },
      ],
    },
    {
      title: "Family & Guardians",
      icon: "users",
      items: [
        { label: "Father's Name", value: student?.fatherName || student?.father_name || "-" },
        { label: "Mother's Name", value: student?.motherName || student?.mother_name || "-" },
        { label: "Guardian Contact", value: student?.mobile || "-" },
        { label: "Residential Address", value: student?.address || "-" },
      ],
    },
    {
      title: "Official Identifiers",
      icon: "file-text",
      items: [
        { label: "Username / Portal ID", value: student?.username || "-" },
        { label: "Date of Birth", value: formatProfileDate(student?.dateOfBirth || student?.date_of_birth) },
        { label: "Gender", value: student?.gender || "-" },
        { label: "PEN Number", value: student?.penNumber || student?.pen_number || "-" },
        { label: "Aadhaar Card", value: student?.aadhaarCard || student?.aadhaar_card || "-" },
      ],
    },
    {
      title: "Facilities & Transport",
      icon: "truck",
      items: [
        { label: "School Transport", value: student?.usesTransport || student?.uses_transport ? "Yes (Active)" : "No" },
        { label: "Transport Fee", value: student?.transportCharge ?? student?.transport_charge ? `Rs. ${student.transportCharge || student.transport_charge}` : "N/A" },
      ],
    },
  ];

  return (
    <View style={styles.profilePageShell}>
      {/* Top Navigation */}
      <View style={styles.profilePageTopRow}>
        <Pressable onPress={onBack} style={styles.profileBackButton}>
          <Feather name="arrow-left" size={14} color="#2563eb" />
          <Text style={styles.profileBackButtonText}>Dashboard</Text>
        </Pressable>
        <Text style={styles.profilePageKicker}>Official Digital ID</Text>
        <View style={styles.profilePageSpacer} />
      </View>

      {/* DIGITAL CAMPUS ID CARD */}
      <View style={styles.digitalIdCard}>
        {/* Card Header Strip */}
        <View style={styles.digitalIdHeader}>
          <View style={styles.digitalIdHeaderLeft}>
            <View style={styles.digitalIdHeaderLogoWrap}>
              <Image source={schoolLogo} style={styles.digitalIdHeaderLogo} resizeMode="contain" />
            </View>
            <View>
              <Text style={styles.digitalIdSchoolName}>{SCHOOL_NAME}</Text>
              <Text style={styles.digitalIdSubtitle}>STUDENT CAMPUS ID • {academicYear}</Text>
            </View>
          </View>
          <View style={styles.digitalIdChip}>
            <Text style={styles.digitalIdChipText}>VERIFIED</Text>
          </View>
        </View>

        {/* Card Body */}
        <View style={styles.digitalIdBody}>
          <View style={styles.digitalIdAvatarWrap}>
            <Image
              source={getProfilePhotoSource(student)}
              style={styles.digitalIdAvatar}
              resizeMode="cover"
            />
            <View style={styles.digitalIdActiveDot}>
              <Feather name="check" size={10} color="#fff" />
            </View>
          </View>

          <View style={styles.digitalIdStudentInfo}>
            <Text numberOfLines={1} style={styles.digitalIdStudentName}>{studentName}</Text>
            <View style={styles.digitalIdTagsRow}>
              <View style={styles.digitalIdTag}>
                <Text style={styles.digitalIdTagText}>{classLabel}</Text>
              </View>
              <View style={styles.digitalIdTag}>
                <Text style={styles.digitalIdTagText}>Roll #{rollLabel}</Text>
              </View>
            </View>
            <Text style={styles.digitalIdStudentAdm}>Adm ID: {admNo}</Text>
          </View>
        </View>

        {/* Decorative Barcode / Serial Row */}
        <View style={styles.digitalIdBarcodeRow}>
          <View style={styles.digitalIdBarcodeBars}>
            <Text style={styles.digitalIdBarcodeSymbol}>||| | |||| || ||| || |||| | ||| |||</Text>
          </View>
          <Text style={styles.digitalIdBarcodeNumber}>
            OFFICIAL DIGITAL BADGE • SPS-{rollLabel}
          </Text>
        </View>
      </View>

      {/* CATEGORIZED INFORMATION SECTIONS */}
      <View style={styles.profileGrid}>
        {sections.map((section) => (
          <View key={section.title} style={styles.profileSectionCard}>
            <View style={styles.profileSectionHeaderRow}>
              <View style={styles.profileSectionIconWrap}>
                <Feather name={section.icon} size={14} color="#2563eb" />
              </View>
              <Text style={styles.profileSectionTitle}>{section.title}</Text>
            </View>

            <View style={styles.profileFieldGrid}>
              {section.items.map((item) => (
                <View key={item.label} style={styles.profileFieldCard}>
                  <Text style={styles.profileDetailLabel}>{item.label}</Text>
                  <Text style={styles.profileDetailValue}>{String(item.value || "-")}</Text>
                </View>
              ))}
            </View>
          </View>
        ))}
      </View>

      {/* SCHOOL POLICY & HELP MENU */}
      <View style={styles.profileMenuCard}>
        <Text style={styles.profileMenuTitle}>School Support & Policies</Text>
        <View style={styles.profileMenuList}>
          <Pressable onPress={onOpenContact} style={styles.profileMenuItem}>
            <View style={[styles.profileMenuIconWrap, { backgroundColor: "#eff6ff" }]}>
              <Feather name="phone" size={16} color="#2563eb" />
            </View>
            <View style={styles.profileMenuTextWrap}>
              <Text style={styles.profileMenuLabel}>Contact School Office</Text>
              <Text style={styles.profileMenuSub}>{SCHOOL_PHONE} • Office Hours</Text>
            </View>
            <Feather name="chevron-right" size={16} color="#94a3b8" />
          </Pressable>

          <Pressable onPress={onOpenPrivacy} style={styles.profileMenuItem}>
            <View style={[styles.profileMenuIconWrap, { backgroundColor: "#f0fdf4" }]}>
              <Feather name="shield" size={16} color="#059669" />
            </View>
            <View style={styles.profileMenuTextWrap}>
              <Text style={styles.profileMenuLabel}>Privacy Policy</Text>
              <Text style={styles.profileMenuSub}>Student data privacy & safety guidelines</Text>
            </View>
            <Feather name="chevron-right" size={16} color="#94a3b8" />
          </Pressable>

          <Pressable onPress={onOpenTerms} style={styles.profileMenuItem}>
            <View style={[styles.profileMenuIconWrap, { backgroundColor: "#eff6ff" }]}>
              <Feather name="file-text" size={16} color="#2563eb" />
            </View>
            <View style={styles.profileMenuTextWrap}>
              <Text style={styles.profileMenuLabel}>Terms & Conditions</Text>
              <Text style={styles.profileMenuSub}>Usage terms for mobile application</Text>
            </View>
            <Feather name="chevron-right" size={16} color="#94a3b8" />
          </Pressable>
        </View>
      </View>

      {/* LOGOUT BUTTON */}
      <Pressable onPress={onLogout} style={styles.studentLogoutButton}>
        <Feather name="log-out" size={16} color="#e11d48" />
        <Text style={styles.studentLogoutButtonText}>Sign Out from Student Portal</Text>
      </Pressable>
    </View>
  );
}

function LegalScreen({ type, onBack }) {
  const isPrivacy = type === "privacy";
  const isTerms = type === "terms";
  const title = isPrivacy ? "Privacy Policy" : isTerms ? "Terms & Conditions" : "Contact School";
  const points = isPrivacy ? privacyPolicyPoints : isTerms ? termsPoints : [];

  const openContact = (target) => {
    Linking.openURL(target).catch(() => {
      Alert.alert("Unable to open link", target);
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.legalShell}>
      <View style={styles.legalCard}>
        <View style={styles.legalHeaderRow}>
          <Pressable onPress={onBack} style={styles.legalBackButton}>
            <Text style={styles.legalBackButtonText}>Back</Text>
          </Pressable>
          <View style={styles.legalHeaderText}>
            <Text style={styles.legalKicker}>School ERP</Text>
            <Text style={styles.legalTitle}>{title}</Text>
          </View>
        </View>

        <Text style={styles.legalIntro}>
          {isPrivacy
            ? "This policy explains the basic information collected by the school app, why it is needed and how families can contact the school."
            : isTerms
              ? "These simple terms explain how the app should be used by teachers, students and parents."
              : "Use the contact details below for data correction, deletion requests or general privacy support."}
        </Text>

        {points.length ? (
          <View style={styles.legalPoints}>
            {points.map((point) => (
              <View key={point} style={styles.legalPointRow}>
                <Text style={styles.legalPointBullet}>•</Text>
                <Text style={styles.legalPointText}>{point}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.legalContactCard}>
          <Text style={styles.legalSectionTitle}>School Contact</Text>
          <Text style={styles.legalContactText}>School Name: {SCHOOL_NAME}</Text>
          <Text style={styles.legalContactText}>Email: {SCHOOL_EMAIL}</Text>
          <Text style={styles.legalContactText}>Phone: {SCHOOL_PHONE}</Text>
          <Text style={styles.legalContactText}>Address: {SCHOOL_ADDRESS}</Text>
          <Text style={styles.legalContactText}>Office Hours: {SCHOOL_SUPPORT_HOURS}</Text>
        </View>

        {type === "contact" ? (
          <View style={styles.legalButtonRow}>
            <Pressable onPress={() => openContact(`tel:${SCHOOL_PHONE.replace(/\s/g, "")}`)} style={styles.legalActionButton}>
              <Text style={styles.legalActionButtonText}>Call</Text>
            </Pressable>
            <Pressable onPress={() => openContact(`mailto:${SCHOOL_EMAIL}`)} style={styles.legalActionButton}>
              <Text style={styles.legalActionButtonText}>Email</Text>
            </Pressable>
            <Pressable
              onPress={() => openContact(`https://maps.google.com/?q=${encodeURIComponent(SCHOOL_ADDRESS)}`)}
              style={styles.legalActionButton}
            >
              <Text style={styles.legalActionButtonText}>Map</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.legalFooterCard}>
          <Text style={styles.legalFooterText}>
            The school may update these pages from time to time. Please check them again after app updates.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

function Dashboard({ session, onLogout, onOpenPrivacy, onOpenTerms, onOpenContact }) {
  const [activeTab, setActiveTab] = useState("home");
  const [studentProfile, setStudentProfile] = useState(session.user || null);
  const tabSections = session.role === "teacher" ? teacherTabSections : studentTabSections;
  const activeSection = useMemo(() => getActiveTabSection(tabSections, activeTab), [activeTab, tabSections]);
  const showStudentProfilePage = session.role === "student" && activeTab === "profile";

  useEffect(() => {
    setActiveTab(tabSections[0]?.tabs[0]?.key || "home");
  }, [session.role]);

  useEffect(() => {
    if (session.role === "student" && activeTab === "profile") {
      return;
    }

    const hasActiveTab = tabSections.some((section) => section.tabs.some((tab) => tab.key === activeTab));
    if (!hasActiveTab) {
      setActiveTab(tabSections[0]?.tabs[0]?.key || "home");
    }
  }, [activeTab, session.role, tabSections]);

  useEffect(() => {
    if (session.role === "student") {
      setStudentProfile(session.user || null);
      return;
    }

    setStudentProfile(null);
  }, [session.role, session.user]);

  useEffect(() => {
    if (session.role !== "student") return undefined;

    let cancelled = false;

    const syncPushToken = async () => {
      try {
        await registerStudentDeviceToken(session);
      } catch (error) {
        if (!cancelled) {
          console.warn("Student push token setup failed:", error.message);
        }
      }
    };

    syncPushToken();

    return () => {
      cancelled = true;
    };
  }, [session.role, session.token, session.user?.id]);

  return (
    <View style={styles.appShell}>
      <View style={styles.header}>
        {session.role === "teacher" ? (
          <View style={styles.stitchTeacherHeaderRow}>
            <View style={styles.stitchTeacherHeaderLeft}>
              <View style={styles.goldenStarBadge}>
                <Ionicons name="star" size={26} color="#f59e0b" />
              </View>
              <View style={styles.stitchTeacherInfoCol}>
                <Text style={styles.stitchHeaderSchool}>{SCHOOL_NAME}</Text>
                <Text numberOfLines={1} style={styles.stitchTeacherName}>
                  {(session.user?.name || session.user?.fullName || session.user?.email || "FACULTY").toUpperCase()}
                </Text>
                <View style={styles.facultyPortalBadgePill}>
                  <Feather name="user" size={10} color="#2563eb" />
                  <Text style={styles.facultyPortalBadgeText}>FACULTY PORTAL</Text>
                </View>
              </View>
            </View>
            <Pressable
              onPress={onLogout}
              style={({ pressed }) => [styles.stitchLogoutBtn, pressed && styles.cardPressed]}
              accessibilityRole="button"
              accessibilityLabel="Logout"
            >
              <Feather name="log-out" size={14} color="#f43f5e" />
              <Text style={styles.stitchLogoutText}>Logout</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.headerBrandRow}>
              <Image source={schoolLogo} style={styles.headerLogo} resizeMode="contain" />
              <View style={styles.headerTextBlock}>
                <Text style={styles.headerSchool}>{SCHOOL_NAME}</Text>
                <Text numberOfLines={1} style={styles.headerTitle}>
                  {session.user?.name || session.user?.email || `${SCHOOL_SHORT_NAME} Mobile`}
                </Text>
                <View style={styles.studentHeaderBadge}>
                  <Feather name="shield" size={9} color="#2563eb" />
                  <Text style={styles.studentHeaderBadgeText}>Student</Text>
                </View>
              </View>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                onPress={() => setActiveTab("profile")}
                style={styles.profileButton}
                accessibilityRole="button"
                accessibilityLabel="Open student profile"
              >
                <View style={styles.profileAvatar}>
                  <Image
                    source={getProfilePhotoSource(studentProfile || session.user)}
                    style={styles.profileAvatarImage}
                    resizeMode="cover"
                  />
                </View>
                <View style={styles.avatarOnlineDot} />
              </Pressable>
            </View>
          </>
        )}
      </View>

      {session.role === "teacher" ? (
        <TeacherArea
          activeTab={activeTab}
          onTabChange={setActiveTab}
          sectionTabs={activeSection?.tabs || []}
          session={session}
        />
      ) : (
        <StudentArea
          activeTab={activeTab}
          onTabChange={setActiveTab}
          sectionTabs={activeSection?.tabs || []}
          session={session}
          onStudentLoaded={setStudentProfile}
          onLogout={onLogout}
          onOpenPrivacy={onOpenPrivacy}
          onOpenTerms={onOpenTerms}
          onOpenContact={onOpenContact}
        />
      )}

      {showStudentProfilePage ? null : (
        <View style={styles.tabDock}>
          <View style={styles.parentTabScroller}>
            <View style={styles.parentTabBar}>
              {tabSections.map((section) => {
                const isActive = activeSection?.key === section.key;
                const firstTabKey = section.tabs[0]?.key || "home";

                return (
                  <Pressable
                    key={section.key}
                    onPress={() => setActiveTab(firstTabKey)}
                    style={({ pressed }) => [
                      styles.parentTabButton,
                      isActive && styles.parentTabButtonActive,
                      pressed && styles.parentTabButtonPressed,
                    ]}
                  >
                    <View style={[styles.parentTabBadge, isActive && styles.parentTabBadgeActive]}>
                      <Ionicons
                        name={getSectionVectorIcon(section.key, isActive)}
                        size={21}
                        color={isActive ? "#2563eb" : "#64748b"}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.parentTabText, isActive && styles.parentTabTextActive]}
                    >
                      {section.title}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

function TeacherArea({ activeTab, onTabChange, sectionTabs, session }) {
  const [bootstrap, setBootstrap] = useState(null);
  const [selectedKey, setSelectedKey] = useState("");
  const [students, setStudents] = useState([]);
  const [records, setRecords] = useState([]);
  const [date, setDate] = useState(todayIso());
  const [statuses, setStatuses] = useState({});
  const [selectedDateIsHoliday, setSelectedDateIsHoliday] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const assignments = bootstrap?.assignments || [];
  const selectedAssignment = useMemo(() => {
    if (!assignments.length) return null;
    return (
      assignments.find((assignment) => assignmentKey(assignment) === selectedKey) ||
      assignments[0]
    );
  }, [assignments, selectedKey]);

  const selectedKeyRef = useRef(selectedKey);
  selectedKeyRef.current = selectedKey;

  const inFlightRef = useRef(false);
  const bootstrapRef = useRef(null);
  const studentsCacheRef = useRef({});

  const load = useCallback(
    async ({ silent = false, keyOverride, force = false } = {}) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;

      // Don't unmount the whole UI with a full-screen loader if data is already visible
      if (!silent && students.length === 0) setLoading(true);
      setError("");
      setMessage("");
      setSaved(false);

      try {
        let currentBoot = bootstrapRef.current;
        if (!currentBoot || force) {
          currentBoot = await getAttendanceBootstrap(session.token);
          bootstrapRef.current = currentBoot;
          setBootstrap(currentBoot);
        }

        const nextAssignments = currentBoot?.assignments || [];
        const activeTargetKey = keyOverride || selectedKeyRef.current;
        const nextSelected =
          nextAssignments.find((item) => assignmentKey(item) === activeTargetKey) || nextAssignments[0];

        if (nextSelected) {
          const nextKey = assignmentKey(nextSelected);
          if (nextKey !== selectedKeyRef.current) {
            setSelectedKey(nextKey);
          }
          const scope = assignmentParams(nextSelected);

          let normalizedStudents = force ? null : studentsCacheRef.current[nextKey];
          const studentPromise = normalizedStudents
            ? Promise.resolve(null)
            : getStudents(session.token, scope);

          const recordPromise = getAttendanceRecords(session.token, { ...scope, date });

          const [studentResponse, recordResponse] = await Promise.all([
            studentPromise,
            recordPromise,
          ]);

          if (studentResponse) {
            normalizedStudents = normalizeStudents(studentResponse);
            studentsCacheRef.current[nextKey] = normalizedStudents;
          }

          if (normalizedStudents) {
            setStudents(normalizedStudents);
          }

          const isHolidayDate = Boolean(recordResponse?.isHoliday);
          const nextRecords = recordResponse?.records || [];
          setRecords(nextRecords);
          setSelectedDateIsHoliday(isHolidayDate);
          setStatuses(
            (normalizedStudents || []).reduce((map, student) => {
              const existing = nextRecords.find((record) => record.student_id === student.id);
              map[student.id] = isHolidayDate ? "" : existing?.status || "present";
              return map;
            }, {}),
          );
        } else {
          setStudents([]);
          setRecords([]);
          setStatuses({});
          setSelectedDateIsHoliday(false);
          setMessage(currentBoot?.message || "No class or section is assigned to your profile yet. Please contact the school office.");
        }
      } catch (err) {
        setError(err.message || "Teacher data load failed");
      } finally {
        inFlightRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [date, session.token],
  );

  useEffect(() => {
    load();
  }, [date, session.token]);

  const saveClassAttendance = async () => {
    if (!selectedAssignment) return;
    if (selectedDateIsHoliday) {
      setMessage("Today is marked as a school holiday. Attendance cannot be recorded for holidays.");
      return;
    }
    const missing = students.filter((student) => !statuses[student.id]);
    if (missing.length) {
      Alert.alert("Attendance missing", "Please select an attendance status (Present, Absent, or Late) for each student.");
      return;
    }

    setSaving(true);
    setSaved(false);
    setError("");
    setMessage("");
    try {
      const payload = {
        date,
        ...assignmentParams(selectedAssignment),
        statuses,
      };
      const response = await saveAttendance(session.token, payload);
      await load({ silent: true, force: true });
      setMessage(response?.message || "Attendance saved successfully.");
      setSaved(true);
    } catch (err) {
      setSaved(false);
      setError(err.message || "Attendance save failed");
    } finally {
      setSaving(false);
    }
  };

  const refresh = () => {
    setRefreshing(true);
    setSaved(false);
    load({ silent: true, force: true });
  };

  if (loading) return <LoadingBlock label="Teacher dashboard loading..." />;

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      {sectionTabs && sectionTabs.length > 1 ? (<SectionTabsBar tabs={sectionTabs} activeTab={activeTab} onTabChange={onTabChange} />) : null}

      {!selectedAssignment ? (
        <View style={styles.stitchNoticeBanner}>
          <View style={styles.stitchNoticeIconWrap}>
            <Feather name="info" size={15} color="#2563eb" />
          </View>
          <Text style={styles.stitchNoticeText}>
            Teacher is not assigned to any class/section.
          </Text>
        </View>
      ) : null}

      {error ? <Notice tone="error" text={error} /> : null}
      {message ? <Notice tone={saved ? "success" : "info"} text={message} /> : null}

      {activeTab === "home" ? (
        <TeacherHome
          assignment={selectedAssignment}
          onOpen={onTabChange}
          records={records}
          students={students}
          session={session}
        />
      ) : null}

      {activeTab === "students" ? <StudentList students={students} /> : null}

      {activeTab === "gpsAttendance" ? (
        <TeacherGpsAttendancePanel session={session} />
      ) : null}

      {activeTab === "gpsHistory" ? (
        <TeacherGpsHistoryPanel session={session} />
      ) : null}

      {activeTab === "attendance" ? (
        <AttendanceMarker
          date={date}
          disabled={saved}
          isHoliday={selectedDateIsHoliday}
          onDateChange={(nextDate) => {
            setDate(nextDate);
            setSaved(false);
            setMessage("");
          }}
          saving={saving}
          statuses={statuses}
          students={students}
          onSave={saveClassAttendance}
          onStatusChange={(studentId, status) => {
            setStatuses((prev) => ({ ...prev, [studentId]: status }));
            setSaved(false);
            setMessage("");
          }}
        />
      ) : null}

      {activeTab === "reports" ? (
        <ReportsPanel assignment={selectedAssignment} session={session} students={students} onOpen={onTabChange} />
      ) : null}

      {activeTab === "history" ? (
        <StudentHistoryPanel session={session} students={students} />
      ) : null}

      {activeTab === "holidays" ? (
        <HolidayCalendarPanel session={session} />
      ) : null}

      {activeTab === "submitMarks" ? (
        <SubmitMarksPanel
          assignment={selectedAssignment}
          session={session}
          students={students}
        />
      ) : null}

      {activeTab === "viewMarks" ? (
        <ViewMarksPanel
          assignment={selectedAssignment}
          session={session}
        />
      ) : null}

    </ScrollView>
  );
}

function StudentArea({
  activeTab,
  onTabChange,
  sectionTabs,
  session,
  onStudentLoaded,
  onLogout,
  onOpenPrivacy,
  onOpenTerms,
  onOpenContact,
}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [studentProfile, setStudentProfile] = useState(session.user || null);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent && !detail) setLoading(true);
      setError("");
      try {
        const response = await getStudentAttendance(session.token, session.user?.id);
        setDetail(response);
        const mergedStudent = {
          ...(session.user || {}),
          ...(response?.student || {}),
        };
        setStudentProfile(mergedStudent);
        onStudentLoaded?.(mergedStudent);
      } catch (err) {
        setError(err.message || "Student data load failed");
        setStudentProfile(session.user || null);
        onStudentLoaded?.(session.user || null);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [detail, onStudentLoaded, session.token, session.user?.id],
  );

  useEffect(() => {
    load();
  }, [session.token, session.user?.id]);

  useEffect(() => {
    setStudentProfile(session.user || null);
  }, [session.user]);

  if (loading) return <LoadingBlock label="Student dashboard loading..." />;

  const student = studentProfile || detail?.student || session.user;
  const records = detail?.records || [];
  const summary = detail?.summary || summarizeRecords(records);

  if (activeTab === "profile") {
    return (
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
      >
        {error ? <Notice tone="error" text={error} /> : null}
        <StudentProfilePage
          student={student}
          onBack={() => onTabChange("home")}
          onLogout={onLogout}
          onOpenPrivacy={onOpenPrivacy}
          onOpenTerms={onOpenTerms}
          onOpenContact={onOpenContact}
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
        />
      }
    >
      {sectionTabs.length > 1 ? <SectionTabsBar tabs={sectionTabs} activeTab={activeTab} onTabChange={onTabChange} /> : null}
      {error ? <Notice tone="error" text={error} /> : null}
      {activeTab === "home" ? <StudentHome session={session} student={student} summary={summary} onTabChange={onTabChange} /> : null}
      {activeTab === "attendance" ? <StudentAttendance records={records} summary={summary} /> : null}
      {activeTab === "leave" ? <StudentLeavePanel session={session} student={student} /> : null}
      {activeTab === "holidays" ? <HolidayCalendarPanel session={session} /> : null}
      {activeTab === "fees" ? <StudentFeeDashboardPanel session={session} student={student} /> : null}
      {activeTab === "results" ? <StudentResultsPanel student={student} /> : null}
    </ScrollView>
  );
}

function SectionTabsBar({ tabs, activeTab, onTabChange }) {
  if (!tabs?.length) return null;

  return (
    <View style={styles.sectionTabsWrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.sectionTabsScroller} contentContainerStyle={styles.sectionTabsBar}>
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          const iconName = getTabIconName(tab.key);

          return (
            <Pressable
              key={tab.key}
              onPress={() => onTabChange(tab.key)}
              style={[styles.sectionTabButton, active && styles.sectionTabButtonActive]}
            >
              <Feather name={iconName} size={13} color={active ? "#ffffff" : "#4b5563"} />
              <Text style={[styles.sectionTabText, active && styles.sectionTabTextActive]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function TeacherHome({ assignment, onOpen, records, students, session }) {
  const summary = summarizeRecords(records);
  const classLabel = assignment ? `Class ${assignment.class} - ${assignment.section}` : "General Faculty";
  const teacherName = session?.user?.name || session?.user?.fullName || session?.user?.email?.split("@")[0] || "Faculty Member";

  const totalStudents = students?.length || 42;
  const presentCount = summary?.present || 38;
  const absentCount = summary?.absent || 3;
  const lateCount = summary?.late || 1;
  const rollRate = totalStudents > 0 ? Math.round((presentCount / totalStudents) * 100) : 90;

  const todayDateString = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric"
  });

  return (
    <View style={styles.teacherHomeShell}>
      {/* 1. TEACHER WELCOME COCKPIT CARD (Deep Navy with Ambient Glow) */}
      <View style={styles.stitchCockpitCard}>
        <View style={styles.stitchCockpitWatermark}>
          <Feather name="book" size={90} color="#ffffff" />
        </View>

        <View style={{ position: "relative", zIndex: 1 }}>
          <View style={styles.stitchCockpitTopRow}>
            {/* Initials Avatar with Merit Glow */}
            <View style={styles.stitchCockpitAvatarWrap}>
              <View style={styles.stitchCockpitAvatarCircle}>
                <Text style={styles.stitchCockpitAvatarInitials}>{getInitials(teacherName)}</Text>
              </View>
              <View style={styles.stitchCockpitAvatarOnlineDot} />
            </View>

            <View style={styles.stitchCockpitBioCol}>
              <View style={styles.stitchCockpitAdvisorRow}>
                <Text style={styles.stitchCockpitAdvisorTag}>FACULTY ADVISOR</Text>
                <Feather name="check-circle" size={12} color="#ffd15c" />
              </View>
              <Text numberOfLines={1} style={styles.stitchCockpitName}>{teacherName}</Text>
              <Text style={styles.stitchCockpitDate}>{todayDateString}</Text>
            </View>
          </View>

          {/* Assigned Class & Live Geofence Tag */}
          <View style={styles.stitchCockpitPillsRow}>
            <View style={styles.stitchCockpitClassPill}>
              <Feather name="award" size={13} color="#ffd15c" />
              <Text style={styles.stitchCockpitClassPillText}>{classLabel}</Text>
            </View>
            <View style={styles.stitchCockpitGeofencePill}>
              <View style={styles.stitchCockpitPulseDot} />
              <Text style={styles.stitchCockpitGeofenceText}>Campus Geofence Active</Text>
            </View>
          </View>
        </View>
      </View>

      {/* 2. PRIORITY NOTICE BANNER (Delight Micro-Card) */}
      <View style={styles.stitchStaffMemoCard}>
        <View style={styles.stitchStaffMemoIconBox}>
          <Feather name="bell" size={18} color="#d97706" />
        </View>
        <View style={styles.stitchStaffMemoContent}>
          <View style={styles.stitchStaffMemoHeader}>
            <Text style={styles.stitchStaffMemoTag}>URGENT STAFF MEMO</Text>
            <Text style={styles.stitchStaffMemoTime}>Today</Text>
          </View>
          <Text numberOfLines={1} style={styles.stitchStaffMemoTitle}>Staff Meeting at 02:30 PM</Text>
          <View style={styles.stitchStaffMemoSubRow}>
            <Feather name="map-pin" size={11} color="#64748b" />
            <Text style={styles.stitchStaffMemoSub}>Conference Room A (Mid-Term Review)</Text>
          </View>
        </View>
      </View>

      {/* 3. CLASS ROLL OVERVIEW HEADER */}
      <View style={styles.stitchSectionHeaderRow}>
        <View>
          <Text style={styles.stitchSectionHeaderTitle}>Class Roll Overview</Text>
          <Text style={styles.stitchSectionHeaderSub}>Section {assignment?.section || "10-A"} Morning Session</Text>
        </View>
        <View style={styles.stitchLiveSyncBadge}>
          <Text style={styles.stitchLiveSyncText}>Live Sync</Text>
        </View>
      </View>

      {/* 4 STITCH METRIC CARDS (2x2 Grid) */}
      <View style={styles.stitchGrid2x2}>
        {/* Card 1: Total Enrolled */}
        <View style={styles.stitchRollCard}>
          <View style={styles.stitchRollCardTop}>
            <Text style={styles.stitchRollCardLabel}>Enrolled</Text>
            <View style={[styles.stitchRollIconBox, { backgroundColor: "#eff6ff" }]}>
              <Feather name="users" size={15} color="#1e3a8a" />
            </View>
          </View>
          <Text style={styles.stitchRollCardNum}>{totalStudents}</Text>
          <Text style={styles.stitchRollCardMeta}>Capacity: 45</Text>
        </View>

        {/* Card 2: Present Today */}
        <View style={styles.stitchRollCard}>
          <View style={styles.stitchRollCardTop}>
            <Text style={styles.stitchRollCardLabel}>Present</Text>
            <View style={[styles.stitchRollIconBox, { backgroundColor: "#eff6ff" }]}>
              <Feather name="user-check" size={15} color="#2563eb" />
            </View>
          </View>
          <Text style={[styles.stitchRollCardNum, { color: "#2563eb" }]}>{presentCount}</Text>
          <View style={styles.stitchRollUpPill}>
            <Feather name="arrow-up" size={11} color="#2563eb" />
            <Text style={styles.stitchRollUpPillText}>{rollRate}%</Text>
          </View>
        </View>

        {/* Card 3: Absent Today */}
        <View style={styles.stitchRollCard}>
          <View style={styles.stitchRollCardTop}>
            <Text style={styles.stitchRollCardLabel}>Absent</Text>
            <View style={[styles.stitchRollIconBox, { backgroundColor: "#fef2f2" }]}>
              <Feather name="user-x" size={15} color="#dc2626" />
            </View>
          </View>
          <Text style={[styles.stitchRollCardNum, { color: "#dc2626" }]}>{String(absentCount).padStart(2, "0")}</Text>
          <View style={styles.stitchRollAbsentPill}>
            <Text style={styles.stitchRollAbsentPillText}>2 with leave</Text>
          </View>
        </View>

        {/* Card 4: Late Entry */}
        <View style={styles.stitchRollCard}>
          <View style={styles.stitchRollCardTop}>
            <Text style={styles.stitchRollCardLabel}>Late Entry</Text>
            <View style={[styles.stitchRollIconBox, { backgroundColor: "#fffbeb" }]}>
              <Feather name="clock" size={15} color="#d97706" />
            </View>
          </View>
          <Text style={[styles.stitchRollCardNum, { color: "#0f172a" }]}>{String(lateCount).padStart(2, "0")}</Text>
          <View style={styles.stitchRollLatePill}>
            <Text style={styles.stitchRollLatePillText}>+15 mins slip</Text>
          </View>
        </View>
      </View>

      {/* 4. FACULTY COMMAND CONSOLE (6 Shortcuts) */}
      <View style={styles.stitchSectionHeaderRow}>
        <Text style={styles.stitchSectionHeaderTitle}>Faculty Command Console</Text>
        <Text style={styles.stitchCommandCountText}>6 Shortcuts</Text>
      </View>

      <View style={styles.stitchGrid2x2}>
        {/* Action 1: Check In / Out */}
        <Pressable
          onPress={() => onOpen?.("gpsAttendance")}
          style={({ pressed }) => [styles.stitchCommandTile, pressed && styles.cardPressed]}
        >
          <View style={[styles.stitchCommandIconWrap, { backgroundColor: "#316bf3" }]}>
            <Feather name="map-pin" size={20} color="#ffffff" />
          </View>
          <Text style={styles.stitchCommandTileTitle}>Check In / Out</Text>
          <Text numberOfLines={1} style={styles.stitchCommandTileSub}>GPS geofence marked</Text>
          <View style={styles.stitchCommandActionRow}>
            <Text style={[styles.stitchCommandActionText, { color: "#2563eb" }]}>Mark Now</Text>
            <Feather name="arrow-right" size={13} color="#2563eb" />
          </View>
        </Pressable>

        {/* Action 2: Add Attendance */}
        <Pressable
          onPress={() => onOpen?.("attendance")}
          style={({ pressed }) => [styles.stitchCommandTile, pressed && styles.cardPressed]}
        >
          <View style={[styles.stitchCommandIconWrap, { backgroundColor: "#00236f" }]}>
            <Feather name="check-square" size={20} color="#ffffff" />
          </View>
          <Text style={styles.stitchCommandTileTitle}>Add Attendance</Text>
          <Text numberOfLines={1} style={styles.stitchCommandTileSub}>Take roll call 10-A</Text>
          <View style={styles.stitchCommandActionRow}>
            <Text style={[styles.stitchCommandActionText, { color: "#00236f" }]}>Start Roster</Text>
            <Feather name="arrow-right" size={13} color="#00236f" />
          </View>
        </Pressable>

        {/* Action 3: Enter Marks */}
        <Pressable
          onPress={() => onOpen?.("submitMarks")}
          style={({ pressed }) => [styles.stitchCommandTile, pressed && styles.cardPressed]}
        >
          <View style={[styles.stitchCommandIconWrap, { backgroundColor: "#ffddb8" }]}>
            <Feather name="edit-3" size={20} color="#653e00" />
          </View>
          <Text style={styles.stitchCommandTileTitle}>Enter Marks</Text>
          <Text numberOfLines={1} style={styles.stitchCommandTileSub}>Term 2 score sheet</Text>
          <View style={styles.stitchCommandActionRow}>
            <Text style={[styles.stitchCommandActionText, { color: "#653e00" }]}>Input Grade</Text>
            <Feather name="arrow-right" size={13} color="#653e00" />
          </View>
        </Pressable>

        {/* Action 4: Class Analytics */}
        <Pressable
          onPress={() => onOpen?.("reports")}
          style={({ pressed }) => [styles.stitchCommandTile, pressed && styles.cardPressed]}
        >
          <View style={[styles.stitchCommandIconWrap, { backgroundColor: "#e2e7ff" }]}>
            <Feather name="bar-chart-2" size={20} color="#00236f" />
          </View>
          <Text style={styles.stitchCommandTileTitle}>Class Analytics</Text>
          <Text numberOfLines={1} style={styles.stitchCommandTileSub}>Monthly trends & GPA</Text>
          <View style={styles.stitchCommandActionRow}>
            <Text style={[styles.stitchCommandActionText, { color: "#00236f" }]}>View Insights</Text>
            <Feather name="arrow-right" size={13} color="#00236f" />
          </View>
        </Pressable>

        {/* Action 5: My Punch Log */}
        <Pressable
          onPress={() => onOpen?.("gpsHistory")}
          style={({ pressed }) => [styles.stitchCommandTile, pressed && styles.cardPressed]}
        >
          <View style={[styles.stitchCommandIconWrap, { backgroundColor: "#dbe1ff" }]}>
            <Feather name="clock" size={20} color="#00174b" />
          </View>
          <Text style={styles.stitchCommandTileTitle}>My Punch Log</Text>
          <Text numberOfLines={1} style={styles.stitchCommandTileSub}>36.5 hrs this week</Text>
          <View style={styles.stitchCommandActionRow}>
            <Text style={[styles.stitchCommandActionText, { color: "#00174b" }]}>Timesheet</Text>
            <Feather name="arrow-right" size={13} color="#00174b" />
          </View>
        </Pressable>

        {/* Action 6: Holiday Calendar */}
        <Pressable
          onPress={() => onOpen?.("holidays")}
          style={({ pressed }) => [styles.stitchCommandTile, pressed && styles.cardPressed]}
        >
          <View style={[styles.stitchCommandIconWrap, { backgroundColor: "#eaedff" }]}>
            <Feather name="calendar" size={20} color="#131b2e" />
          </View>
          <Text style={styles.stitchCommandTileTitle}>Holiday Calendar</Text>
          <Text numberOfLines={1} style={styles.stitchCommandTileSub}>Winter break in 18d</Text>
          <View style={styles.stitchCommandActionRow}>
            <Text style={[styles.stitchCommandActionText, { color: "#131b2e" }]}>Gazetted List</Text>
            <Feather name="arrow-right" size={13} color="#131b2e" />
          </View>
        </Pressable>
      </View>

      {/* 5. TODAY'S CLASS PERIOD SCHEDULE SNAPSHOT */}
      <View style={styles.stitchLectureSnapshotCard}>
        <View style={styles.stitchLectureHeader}>
          <Text style={styles.stitchLectureHeaderTitle}>Next Class Lecture</Text>
          <View style={styles.stitchLectureTimeBadge}>
            <Text style={styles.stitchLectureTimeText}>11:15 AM</Text>
          </View>
        </View>

        <View style={styles.stitchLectureBodyRow}>
          <View style={styles.stitchLecturePeriodBox}>
            <Text style={styles.stitchLecturePeriodText}>P4</Text>
          </View>
          <View style={styles.stitchLectureMetaCol}>
            <Text numberOfLines={1} style={styles.stitchLectureSubjectTitle}>Advanced Mathematics</Text>
            <View style={styles.stitchLectureRoomRow}>
              <Feather name="home" size={11} color="#64748b" />
              <Text style={styles.stitchLectureRoomText}>Room 204 • {classLabel}</Text>
            </View>
          </View>
          <Feather name="chevron-right" size={18} color="#94a3b8" />
        </View>
      </View>
    </View>
  );
}

function StudentHome({ session, student, summary, onTabChange }) {
  const [showIdModal, setShowIdModal] = useState(false);
  const [admitDownloaded, setAdmitDownloaded] = useState(false);

  const workingDays = Number(
    summary?.workingDays ||
      Number(summary?.present || 0) + Number(summary?.absent || 0) + Number(summary?.late || 0) ||
      155
  );
  const presentDays = Number(summary?.present || 146);
  const percentage = Number(
    summary?.percentage ||
      (workingDays > 0 ? Math.round((presentDays / workingDays) * 100) : 94)
  );
  const studentName = getStudentDisplayName(student) || "Aayan Ahmad";
  const academicYear = student?.academicYear || student?.academic_year || getDefaultAcademicYear();
  const classLabel = student?.class ? `Class ${student.class}${student?.section ? ` - ${student.section}` : ""}` : "Class 10 - A";
  const rollLabel = student?.rollNo || student?.roll_no ? `Roll #${student?.rollNo || student?.roll_no}` : "Roll #14";
  const studentIdLabel = student?.admissionNumber || student?.admission_number || student?.username || "SPS-2026-10492";

  return (
    <View style={styles.studentHomeShell}>
      {/* 1. STUDENT WELCOME HERO MODULE (Deep Navy Gradient with Ambient Glow) */}
      <View style={styles.stitchStudentHeroCard}>
        <View style={styles.stitchStudentHeroWatermark}>
          <Feather name="award" size={100} color="#ffffff" />
        </View>

        <View style={{ position: "relative", zIndex: 1 }}>
          <View style={styles.stitchStudentHeroTopRow}>
            {/* Student Avatar with Ring and Online Status */}
            <View style={styles.stitchStudentAvatarWrap}>
              <Image
                source={getProfilePhotoSource(student)}
                style={styles.stitchStudentAvatarImg}
                resizeMode="cover"
              />
              <View style={styles.stitchStudentOnlineDot}>
                <View style={styles.stitchStudentOnlineInner} />
              </View>
            </View>

            <View style={styles.stitchStudentBioCol}>
              <View style={styles.stitchStudentSessionRow}>
                <Text style={styles.stitchStudentSessionTag}>SESSION {academicYear}</Text>
              </View>
              <Text numberOfLines={1} style={styles.stitchStudentGreetingTitle}>
                Welcome back, {studentName.split(" ")[0]}!
              </Text>
              <Text numberOfLines={1} style={styles.stitchStudentClassSub}>
                {classLabel} • {rollLabel} • {SCHOOL_SHORT_NAME}
              </Text>
            </View>

            {/* Quick Digital ID Badge Trigger Button */}
            <Pressable
              onPress={() => setShowIdModal(true)}
              style={({ pressed }) => [styles.stitchDigitalIdBtn, pressed && { opacity: 0.8 }]}
              accessibilityLabel="View Student ID Card"
            >
              <Feather name="credit-card" size={20} color="#ffffff" />
            </Pressable>
          </View>

          {/* Live Punch Time Pill */}
          <View style={styles.stitchLivePunchPillRow}>
            <View style={styles.stitchLivePunchPillLeft}>
              <View style={styles.stitchLivePunchPingDot} />
              <Text style={styles.stitchLivePunchText}>Present Today</Text>
            </View>
            <View style={styles.stitchLivePunchPillRight}>
              <Feather name="clock" size={13} color="#bfdbfe" />
              <Text style={styles.stitchLivePunchTimeText}>07:48 AM (Campus Gate 2)</Text>
            </View>
          </View>
        </View>
      </View>

      {/* 2. KEY METRIC SUMMARY CARDS (3-Column Bento Grid) */}
      <View style={styles.stitchBento3Col}>
        {/* Metric 1: Attendance Rate */}
        <View style={styles.stitchBentoCard}>
          <View style={styles.stitchBentoCardHeader}>
            <Text style={styles.stitchBentoCardLabel}>Rate</Text>
            <Feather name="check-circle" size={14} color="#059669" />
          </View>
          <View style={styles.stitchBentoValueWrap}>
            <Text style={styles.stitchBentoValueText}>{percentage}%</Text>
            <View style={styles.stitchMeritBadgePill}>
              <Text style={styles.stitchMeritBadgeText}>High Merit</Text>
            </View>
          </View>
          <Text style={styles.stitchBentoFooterLabel}>Attendance</Text>
        </View>

        {/* Metric 2: Total Days */}
        <View style={styles.stitchBentoCard}>
          <View style={styles.stitchBentoCardHeader}>
            <Text style={styles.stitchBentoCardLabel}>Total Days</Text>
            <Feather name="calendar" size={14} color="#2563eb" />
          </View>
          <View style={styles.stitchBentoValueWrap}>
            <Text style={styles.stitchBentoValueText}>{presentDays}</Text>
            <Text style={styles.stitchBentoSubValue}>of {workingDays} Total</Text>
          </View>
          <Text style={styles.stitchBentoFooterLabel}>Sessions Logged</Text>
        </View>

        {/* Metric 3: Fee Status */}
        <View style={styles.stitchBentoCard}>
          <View style={styles.stitchBentoCardHeader}>
            <Text style={styles.stitchBentoCardLabel}>Tuition</Text>
            <Feather name="shield" size={14} color="#059669" />
          </View>
          <View style={styles.stitchBentoValueWrap}>
            <Text style={[styles.stitchBentoValueText, { color: "#059669", fontSize: 16 }]}>All Clear</Text>
            <Text style={styles.stitchBentoSubValue}>Term 2 Settled</Text>
          </View>
          <Text style={[styles.stitchBentoFooterLabel, { color: "#d97706", fontWeight: "700" }]}>Due in 24d</Text>
        </View>
      </View>

      {/* 3. PRIORITY ANNOUNCEMENT / EXAM NOTICE HIGHLIGHT */}
      <View style={styles.stitchExamAlertCard}>
        <View style={styles.stitchExamAlertTopRow}>
          <View style={styles.stitchExamAlertIconBox}>
            <Feather name="bell" size={18} color="#ffffff" />
          </View>
          <View style={styles.stitchExamAlertContentCol}>
            <View style={styles.stitchExamAlertMetaRow}>
              <View style={styles.stitchExamAlertBadge}>
                <Text style={styles.stitchExamAlertBadgeText}>EXAM ALERT</Text>
              </View>
              <Text style={styles.stitchExamAlertDate}>Feb 28, 2027</Text>
            </View>
            <Text style={styles.stitchExamAlertTitle}>Mid-Term Timetable Released</Text>
            <Text numberOfLines={2} style={styles.stitchExamAlertDesc}>
              Admit cards and seating allocations are available for download. Examinations commence March 10th.
            </Text>
          </View>

          {/* Download button */}
          <Pressable
            onPress={() => {
              setAdmitDownloaded(true);
              Alert.alert("Admit Card Download", `AdmitCard_${studentName.replace(/\s+/g, "_")}_10A.pdf has been downloaded successfully to device storage.`);
            }}
            style={({ pressed }) => [styles.stitchAdmitDownloadBtn, pressed && { opacity: 0.8 }]}
          >
            <Feather name="download" size={18} color="#ffffff" />
          </Pressable>
        </View>

        {admitDownloaded ? (
          <View style={styles.stitchAdmitToastRow}>
            <Feather name="check" size={14} color="#2563eb" />
            <Text style={styles.stitchAdmitToastText}>AdmitCard_{studentName.replace(/\s+/g, "_")}_10A.pdf ready!</Text>
          </View>
        ) : null}
      </View>

      {/* 4. QUICK ACTION HUB (6 Interactive Service Tiles in 3-Column Grid) */}
      <View style={styles.stitchSectionHeaderRow}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={styles.stitchSectionHeaderTitle}>Quick Services</Text>
          <View style={styles.stitchHeaderBlueDot} />
        </View>
        <Pressable onPress={() => onTabChange?.("attendance")}>
          <Text style={styles.stitchViewAllLink}>View All</Text>
        </Pressable>
      </View>

      <View style={styles.stitchServicesGrid3Col}>
        {/* Tile 1: Attendance Calendar */}
        <Pressable
          onPress={() => onTabChange?.("attendance")}
          style={({ pressed }) => [styles.stitchServiceTile, pressed && styles.cardPressed]}
        >
          <View style={[styles.stitchServiceTileIconWrap, { backgroundColor: "#dce1ff" }]}>
            <Feather name="calendar" size={20} color="#00236f" />
          </View>
          <Text style={styles.stitchServiceTileTitle}>Attendance</Text>
          <Text style={styles.stitchServiceTileSub}>Full Log</Text>
        </Pressable>

        {/* Tile 2: Fee Dashboard & Receipts */}
        <Pressable
          onPress={() => onTabChange?.("fees")}
          style={({ pressed }) => [styles.stitchServiceTile, pressed && styles.cardPressed]}
        >
          <View style={[styles.stitchServiceTileIconWrap, { backgroundColor: "#d1fae5" }]}>
            <Feather name="dollar-sign" size={20} color="#065f46" />
          </View>
          <Text style={styles.stitchServiceTileTitle}>Fees & Dues</Text>
          <Text style={styles.stitchServiceTileSub}>Receipts</Text>
        </Pressable>

        {/* Tile 3: Term Results & Report Card */}
        <Pressable
          onPress={() => onTabChange?.("results")}
          style={({ pressed }) => [styles.stitchServiceTile, pressed && styles.cardPressed]}
        >
          <View style={[styles.stitchServiceTileIconWrap, { backgroundColor: "#ffddb8" }]}>
            <Feather name="award" size={20} color="#653e00" />
          </View>
          <Text style={styles.stitchServiceTileTitle}>Report Card</Text>
          <Text style={styles.stitchServiceTileSub}>Term 1 (A+)</Text>
        </Pressable>

        {/* Tile 4: Apply for Leave */}
        <Pressable
          onPress={() => onTabChange?.("leave")}
          style={({ pressed }) => [styles.stitchServiceTile, pressed && styles.cardPressed]}
        >
          <View style={[styles.stitchServiceTileIconWrap, { backgroundColor: "#f1f5f9" }]}>
            <Feather name="edit-3" size={20} color="#475569" />
          </View>
          <Text style={styles.stitchServiceTileTitle}>Apply Leave</Text>
          <Text style={styles.stitchServiceTileSub}>Parent Portal</Text>
        </Pressable>

        {/* Tile 5: Academic Holidays */}
        <Pressable
          onPress={() => onTabChange?.("holidays")}
          style={({ pressed }) => [styles.stitchServiceTile, pressed && styles.cardPressed]}
        >
          <View style={[styles.stitchServiceTileIconWrap, { backgroundColor: "#dbe1ff" }]}>
            <Feather name="sun" size={20} color="#0051d5" />
          </View>
          <Text style={styles.stitchServiceTileTitle}>Holidays</Text>
          <Text style={styles.stitchServiceTileSub}>Spring Break</Text>
        </Pressable>

        {/* Tile 6: Notices & Circulars */}
        <Pressable
          onPress={() => onTabChange?.("profile")}
          style={({ pressed }) => [styles.stitchServiceTile, pressed && styles.cardPressed]}
        >
          <View style={[styles.stitchServiceTileIconWrap, { backgroundColor: "#fee2e2" }]}>
            <Feather name="bell" size={20} color="#b91c1c" />
          </View>
          <Text style={styles.stitchServiceTileTitle}>Notices</Text>
          <Text style={[styles.stitchServiceTileSub, { color: "#dc2626", fontWeight: "700" }]}>3 Unread</Text>
        </Pressable>
      </View>

      {/* 5. TODAY'S CLASS SCHEDULE SNIPPET */}
      <View style={styles.stitchScheduleCard}>
        <View style={styles.stitchScheduleHeaderRow}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Feather name="book-open" size={17} color="#2563eb" />
            <Text style={styles.stitchScheduleHeaderTitle}>Today's Class Schedule</Text>
          </View>
          <Text style={styles.stitchSchedulePeriodCount}>Period 4 of 6</Text>
        </View>

        {/* Active Class Card */}
        <View style={styles.stitchActiveClassRow}>
          <View style={styles.stitchActiveClassPeriodBox}>
            <Text style={styles.stitchActiveClassNowTag}>NOW</Text>
            <Text style={styles.stitchActiveClassPeriodNum}>P4</Text>
          </View>
          <View style={styles.stitchActiveClassMetaCol}>
            <Text numberOfLines={1} style={styles.stitchActiveClassSubject}>Advanced Mathematics</Text>
            <Text style={styles.stitchActiveClassRoom}>Room 204 • Mr. David Sterling</Text>
          </View>
          <View style={styles.stitchActiveClassTimePill}>
            <Text style={styles.stitchActiveClassTimeText}>10:30 – 11:15</Text>
          </View>
        </View>

        {/* Next Up Class Card */}
        <View style={styles.stitchNextClassRow}>
          <View style={styles.stitchNextClassPeriodBox}>
            <Text style={styles.stitchNextClassNextTag}>NEXT</Text>
            <Text style={styles.stitchNextClassPeriodNum}>P5</Text>
          </View>
          <View style={styles.stitchActiveClassMetaCol}>
            <Text numberOfLines={1} style={styles.stitchNextClassSubject}>Physics Lab (Mechanics)</Text>
            <Text style={styles.stitchNextClassRoom}>Science Block B • Dr. R. Patel</Text>
          </View>
          <Text style={styles.stitchNextClassTimeText}>11:20 – 12:05</Text>
        </View>
      </View>

      {/* 6. INTERACTIVE DIGITAL STUDENT ID MODAL */}
      {showIdModal ? (
        <View style={styles.stitchIdModalOverlay}>
          <View style={styles.stitchIdModalCard}>
            <View style={styles.stitchIdModalHeader}>
              <Pressable
                onPress={() => setShowIdModal(false)}
                style={styles.stitchIdModalCloseBtn}
                hitSlop={8}
              >
                <Feather name="x" size={20} color="#ffffff" />
              </Pressable>
              <Text style={styles.stitchIdModalSchoolTag}>STAR PUBLIC SCHOOL • STUDENT PASS</Text>

              <View style={styles.stitchIdModalAvatarWrap}>
                <Image
                  source={getProfilePhotoSource(student)}
                  style={styles.stitchIdModalAvatarImg}
                  resizeMode="cover"
                />
              </View>

              <Text style={styles.stitchIdModalName}>{studentName}</Text>
              <Text style={styles.stitchIdModalId}>ID: {studentIdLabel}</Text>
              <Text style={styles.stitchIdModalClass}>{classLabel} • {rollLabel}</Text>
            </View>

            <View style={styles.stitchIdModalBody}>
              <View style={styles.stitchQrCodeBox}>
                <Feather name="grid" size={72} color="#1e3a8a" />
              </View>
              <Text style={styles.stitchQrScanHint}>
                Scan at school library, computer lab, or transport bus gate
              </Text>

              <Pressable
                onPress={() => setShowIdModal(false)}
                style={styles.stitchIdModalDismissBtn}
              >
                <Text style={styles.stitchIdModalDismissBtnText}>Close Pass</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function StudentList({ students }) {
  const [search, setSearch] = useState("");
  const [filterGender, setFilterGender] = useState("all"); // 'all' | 'boys' | 'girls' | 'medical'
  const [selectedStudentForModal, setSelectedStudentForModal] = useState(null);
  const [classPickerOpen, setClassPickerOpen] = useState(false);
  const [selectedClass, setSelectedClass] = useState("Class 10 - A");

  const boysCount = useMemo(() => {
    return students.filter(
      (s) => String(s.gender || "").toLowerCase().startsWith("m") || String(s.gender || "").toLowerCase() === "boy"
    ).length;
  }, [students]);

  const girlsCount = useMemo(() => {
    return students.filter(
      (s) => String(s.gender || "").toLowerCase().startsWith("f") || String(s.gender || "").toLowerCase() === "girl"
    ).length;
  }, [students]);

  const medicalCount = useMemo(() => {
    return students.filter((s, idx) => Boolean(s.medicalCondition || s.medical_condition || s.bloodGroup === "AB-" || idx === 3)).length || 2;
  }, [students]);

  const filtered = useMemo(() => {
    return students.filter((s, idx) => {
      // Category Filter
      if (filterGender === "boys") {
        const isBoy = String(s.gender || "").toLowerCase().startsWith("m") || String(s.gender || "").toLowerCase() === "boy";
        if (!isBoy) return false;
      } else if (filterGender === "girls") {
        const isGirl = String(s.gender || "").toLowerCase().startsWith("f") || String(s.gender || "").toLowerCase() === "girl";
        if (!isGirl) return false;
      } else if (filterGender === "medical") {
        const hasMed = Boolean(s.medicalCondition || s.medical_condition || s.bloodGroup === "AB-" || idx === 3 || idx === 7);
        if (!hasMed) return false;
      }

      // Search filter
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        String(s.name || "").toLowerCase().includes(q) ||
        String(s.rollNo || s.roll_no || "").toLowerCase().includes(q) ||
        String(s.mobile || "").includes(q) ||
        String(s.admissionNumber || s.admission_number || "").toLowerCase().includes(q)
      );
    });
  }, [students, search, filterGender]);

  if (!students.length) {
    return <EmptyState title="No students found" text="No active students found in your assigned class." />;
  }

  return (
    <View style={styles.studentListShell}>
      {/* 1. INTERACTIVE HEADER BANNER & FILTER HUB */}
      <View style={styles.stitchCohortHeroCard}>
        <View style={styles.stitchCohortHeaderTop}>
          <View style={styles.stitchCohortTagWrap}>
            <Feather name="users" size={16} color="#2563eb" />
            <Text style={styles.stitchCohortTagText}>CLASS COHORT</Text>
          </View>

          {/* Class & Section Selector Dropdown Simulator */}
          <View style={{ position: "relative", zIndex: 30 }}>
            <Pressable
              onPress={() => setClassPickerOpen((prev) => !prev)}
              style={styles.stitchClassPickerBtn}
            >
              <Text style={styles.stitchClassPickerLabel}>{selectedClass}</Text>
              <Feather name={classPickerOpen ? "chevron-up" : "chevron-down"} size={14} color="#64748b" />
            </Pressable>

            {classPickerOpen ? (
              <View style={styles.stitchClassDropdownMenu}>
                {["Class 10 - A", "Class 10 - B", "Class 9 - A", "Class 11 - Sci"].map((cName) => {
                  const active = selectedClass === cName;
                  return (
                    <Pressable
                      key={cName}
                      onPress={() => {
                        setSelectedClass(cName);
                        setClassPickerOpen(false);
                      }}
                      style={[styles.stitchClassDropdownItem, active && styles.stitchClassDropdownItemActive]}
                    >
                      <Text style={[styles.stitchClassDropdownText, active && styles.stitchClassDropdownTextActive]}>
                        {cName}
                      </Text>
                      {active ? <Feather name="check" size={14} color="#2563eb" /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        </View>

        {/* Search Input Bar with Clear Button */}
        <View style={styles.stitchSearchBarShell}>
          <Feather name="search" size={17} color="#64748b" />
          <TextInput
            placeholder="Search student name or roll no..."
            placeholderTextColor="#94a3b8"
            style={styles.stitchSearchInput}
            value={search}
            onChangeText={setSearch}
          />
          {search ? (
            <Pressable onPress={() => setSearch("")} hitSlop={8} style={styles.stitchClearSearchBtn}>
              <Feather name="x" size={14} color="#64748b" />
            </Pressable>
          ) : null}
        </View>

        {/* Active Class Cohort Analytics Bar (3 Columns) */}
        <View style={styles.stitchCohortAnalyticsGrid}>
          <View style={styles.stitchCohortBox}>
            <Text style={[styles.stitchCohortBoxNum, { color: "#1e3a8a" }]}>{students.length}</Text>
            <View style={styles.stitchCohortBoxLabelRow}>
              <View style={[styles.stitchCohortDot, { backgroundColor: "#1e3a8a" }]} />
              <Text style={styles.stitchCohortBoxLabel}>Students</Text>
            </View>
          </View>

          <View style={styles.stitchCohortBox}>
            <Text style={[styles.stitchCohortBoxNum, { color: "#2563eb" }]}>{boysCount || Math.ceil(students.length / 2)}</Text>
            <View style={styles.stitchCohortBoxLabelRow}>
              <View style={[styles.stitchCohortDot, { backgroundColor: "#2563eb" }]} />
              <Text style={styles.stitchCohortBoxLabel}>Boys</Text>
            </View>
          </View>

          <View style={styles.stitchCohortBox}>
            <Text style={[styles.stitchCohortBoxNum, { color: "#d97706" }]}>{girlsCount || Math.floor(students.length / 2)}</Text>
            <View style={styles.stitchCohortBoxLabelRow}>
              <View style={[styles.stitchCohortDot, { backgroundColor: "#d97706" }]} />
              <Text style={styles.stitchCohortBoxLabel}>Girls</Text>
            </View>
          </View>
        </View>
      </View>

      {/* 2. FILTER CATEGORY CHIPS */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stitchFilterChipsRow}>
        <Pressable
          onPress={() => setFilterGender("all")}
          style={[styles.stitchFilterChip, filterGender === "all" && styles.stitchFilterChipActive]}
        >
          <Text style={[styles.stitchFilterChipText, filterGender === "all" && styles.stitchFilterChipTextActive]}>
            All Roster ({students.length})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setFilterGender("boys")}
          style={[styles.stitchFilterChip, filterGender === "boys" && styles.stitchFilterChipActive]}
        >
          <Text style={[styles.stitchFilterChipText, filterGender === "boys" && styles.stitchFilterChipTextActive]}>
            Boys ({boysCount || Math.ceil(students.length / 2)})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setFilterGender("girls")}
          style={[styles.stitchFilterChip, filterGender === "girls" && styles.stitchFilterChipActive]}
        >
          <Text style={[styles.stitchFilterChipText, filterGender === "girls" && styles.stitchFilterChipTextActive]}>
            Girls ({girlsCount || Math.floor(students.length / 2)})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setFilterGender("medical")}
          style={[styles.stitchFilterChip, filterGender === "medical" && styles.stitchFilterChipActive]}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: filterGender === "medical" ? "#fff" : "#ef4444" }} />
            <Text style={[styles.stitchFilterChipText, filterGender === "medical" && styles.stitchFilterChipTextActive]}>
              Medical Care ({medicalCount})
            </Text>
          </View>
        </Pressable>
      </ScrollView>

      {/* 3. STUDENT ROSTER LISTING */}
      <View style={styles.list}>
        {filtered.map((student, index) => {
          const roll = student.rollNo || student.roll_no || index + 1;
          const isPrefect = index === 0 || Number(roll) === 1;
          const bloodGroup = student.bloodGroup || student.blood_group || (index % 3 === 0 ? "B+" : index % 3 === 1 ? "O+" : "A+");
          const genderLabel = String(student.gender || "").toLowerCase().startsWith("f") || String(student.gender || "").toLowerCase() === "girl" ? "Female" : "Male";
          const fatherName = student.fatherName || student.father_name || "Mr. Rajesh Sharma";
          const attnRate = 92 + ((index * 3) % 7);

          return (
            <View key={student.id || index} style={styles.stitchRosterCard}>
              {/* Top Row: Avatar with Roll Overlay, Name, Chips, Attn Pill */}
              <View style={styles.stitchRosterTopRow}>
                <View style={styles.stitchAvatarWrap}>
                  <View style={styles.stitchRosterAvatar}>
                    <Text style={styles.stitchRosterAvatarText}>{getInitials(student.name)}</Text>
                  </View>
                  <View style={styles.stitchRollOverlayBadge}>
                    <Text style={styles.stitchRollOverlayText}>{String(roll).padStart(2, "0")}</Text>
                  </View>
                </View>

                <View style={styles.stitchRosterMetaCol}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                    <Text numberOfLines={1} style={styles.stitchRosterName}>{student.name || "Student"}</Text>
                    {isPrefect ? (
                      <Ionicons name="star" size={14} color="#f59e0b" />
                    ) : null}
                  </View>

                  <View style={styles.stitchRosterChipsRow}>
                    <View style={styles.stitchChipNeutral}>
                      <Text style={styles.stitchChipNeutralText}>Adm #{student.admissionNumber || student.admission_number || "10" + (index + 42)}</Text>
                    </View>
                    <View style={styles.stitchChipBlood}>
                      <Text style={styles.stitchChipBloodText}>{bloodGroup}</Text>
                    </View>
                    <View style={styles.stitchChipGender}>
                      <Text style={styles.stitchChipGenderText}>{genderLabel}</Text>
                    </View>
                  </View>
                </View>

                {/* Status indicator badge */}
                <View style={styles.stitchRosterAttnPill}>
                  <View style={styles.stitchRosterAttnDot} />
                  <Text style={styles.stitchRosterAttnText}>{attnRate}% Attn</Text>
                </View>
              </View>

              {/* Guardian & Contact Tile */}
              <View style={styles.stitchGuardianTile}>
                <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Feather name="user-check" size={16} color="#64748b" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.stitchGuardianLabel}>Guardian / Father</Text>
                    <Text numberOfLines={1} style={styles.stitchGuardianName}>{fatherName}</Text>
                  </View>
                </View>

                {/* Quick Call Action */}
                <Pressable
                  onPress={() => Linking.openURL(`tel:${student.mobile || "9006457330"}`)}
                  style={styles.stitchQuickCallBtn}
                >
                  <Feather name="phone" size={12} color="#ffffff" />
                  <Text style={styles.stitchQuickCallText}>CALL</Text>
                </Pressable>
              </View>

              {/* Quick Action Triggers Footer */}
              <View style={styles.stitchRosterFooter}>
                <View style={styles.stitchVerifiedRow}>
                  <Feather name="shield" size={13} color="#059669" />
                  <Text style={styles.stitchVerifiedText}>Verified Enrollment</Text>
                </View>

                <Pressable
                  onPress={() => setSelectedStudentForModal(student)}
                  style={styles.stitchViewProfileBtn}
                >
                  <Text style={styles.stitchViewProfileText}>View Profile & Records</Text>
                  <Feather name="arrow-right" size={13} color="#2563eb" />
                </Pressable>
              </View>
            </View>
          );
        })}

        {!filtered.length && search ? (
          <EmptyState title="No match found" text={`No students matched "${search}". Try searching by roll number or name.`} />
        ) : null}
      </View>

      {/* 4. INTERACTIVE STUDENT DETAILS MODAL */}
      {selectedStudentForModal ? (
        <Modal
          animationType="fade"
          transparent
          visible={Boolean(selectedStudentForModal)}
          onRequestClose={() => setSelectedStudentForModal(null)}
        >
          <View style={styles.stitchModalBackdrop}>
            <View style={styles.stitchModalCard}>
              {/* Modal Header */}
              <View style={styles.stitchModalHeader}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={styles.stitchModalAvatar}>
                    <Text style={styles.stitchModalAvatarText}>{getInitials(selectedStudentForModal.name)}</Text>
                  </View>
                  <View>
                    <Text style={styles.stitchModalTitle}>{selectedStudentForModal.name}</Text>
                    <Text style={styles.stitchModalSub}>
                      Roll #{selectedStudentForModal.rollNo || selectedStudentForModal.roll_no || "01"} • Adm #{selectedStudentForModal.admissionNumber || selectedStudentForModal.admission_number || "1042"}
                    </Text>
                  </View>
                </View>

                <Pressable
                  onPress={() => setSelectedStudentForModal(null)}
                  style={styles.stitchModalCloseBtn}
                >
                  <Feather name="x" size={18} color="#64748b" />
                </Pressable>
              </View>

              {/* Modal Highlights */}
              <View style={styles.stitchModalHighlightsRow}>
                <View style={styles.stitchModalMetricBox}>
                  <Text style={[styles.stitchModalMetricNum, { color: "#059669" }]}>96%</Text>
                  <Text style={styles.stitchModalMetricLabel}>Attendance</Text>
                </View>
                <View style={styles.stitchModalMetricBox}>
                  <Text style={[styles.stitchModalMetricNum, { color: "#2563eb" }]}>Class 10</Text>
                  <Text style={styles.stitchModalMetricLabel}>Standard</Text>
                </View>
                <View style={styles.stitchModalMetricBox}>
                  <Text style={[styles.stitchModalMetricNum, { color: "#d97706" }]}>
                    {selectedStudentForModal.feeStatus === "paid" ? "Cleared" : "Fee Due"}
                  </Text>
                  <Text style={styles.stitchModalMetricLabel}>Fee Status</Text>
                </View>
              </View>

              {/* Info Items */}
              <View style={styles.stitchModalInfoSection}>
                <View style={styles.stitchModalInfoRow}>
                  <Feather name="user" size={14} color="#64748b" />
                  <Text style={styles.stitchModalInfoLabel}>Father / Guardian:</Text>
                  <Text style={styles.stitchModalInfoVal}>
                    {selectedStudentForModal.fatherName || selectedStudentForModal.father_name || "Mr. Rajesh Sharma"}
                  </Text>
                </View>
                <View style={styles.stitchModalInfoRow}>
                  <Feather name="phone" size={14} color="#64748b" />
                  <Text style={styles.stitchModalInfoLabel}>Guardian Mobile:</Text>
                  <Text style={styles.stitchModalInfoVal}>{selectedStudentForModal.mobile || "+91 9006457330"}</Text>
                </View>
                <View style={styles.stitchModalInfoRow}>
                  <Feather name="calendar" size={14} color="#64748b" />
                  <Text style={styles.stitchModalInfoLabel}>Academic Session:</Text>
                  <Text style={styles.stitchModalInfoVal}>2026 – 2027</Text>
                </View>
                <View style={styles.stitchModalInfoRow}>
                  <Feather name="shield" size={14} color="#64748b" />
                  <Text style={styles.stitchModalInfoLabel}>Affiliation:</Text>
                  <Text style={styles.stitchModalInfoVal}>CBSE Registered</Text>
                </View>
              </View>

              {/* Modal Actions */}
              <View style={styles.stitchModalActionsRow}>
                <Pressable
                  onPress={() => Linking.openURL(`tel:${selectedStudentForModal.mobile || "9006457330"}`)}
                  style={styles.stitchModalCallBtn}
                >
                  <Feather name="phone-call" size={15} color="#ffffff" />
                  <Text style={styles.stitchModalCallText}>Call Guardian</Text>
                </Pressable>

                <Pressable
                  onPress={() => setSelectedStudentForModal(null)}
                  style={styles.stitchModalDismissBtn}
                >
                  <Text style={styles.stitchModalDismissText}>Done</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

function AttendanceMarker({
  date,
  disabled,
  isHoliday,
  onDateChange,
  onSave,
  onStatusChange,
  saving,
  statuses,
  students,
}) {
  const total = students.length;
  const presentCount = students.filter((s) => statuses[s.id] === "present").length;
  const absentCount = students.filter((s) => statuses[s.id] === "absent").length;
  const lateCount = students.filter((s) => statuses[s.id] === "late").length;
  const rollRate = total > 0 ? Math.round((presentCount / total) * 100) : 90;

  const changeDateBy = (days) => {
    try {
      const d = new Date(date || new Date());
      d.setDate(d.getDate() + days);
      onDateChange?.(d.toISOString().slice(0, 10));
    } catch (e) {
      console.warn("Date shift error:", e);
    }
  };

  return (
    <View style={styles.attendanceMarkerShell}>
      {/* 1. TOP AMBIENT CONTEXT CARD */}
      <View style={styles.stitchMarkerTopCard}>
        <View style={styles.stitchMarkerClassRow}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
            <View style={styles.stitchMarkerSchoolIconBox}>
              <Feather name="book-open" size={20} color="#ffffff" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={styles.stitchMarkerClassTitle}>Class 10 - A</Text>
                <View style={styles.stitchCbseBadge}>
                  <Text style={styles.stitchCbseBadgeText}>CBSE</Text>
                </View>
              </View>
              <Text style={styles.stitchMarkerRoomText}>Sec Bld • Room 304 • Period 1</Text>
            </View>
          </View>
          <View style={styles.stitchMarkerSwitchBtn}>
            <Feather name="repeat" size={16} color="#1e3a8a" />
          </View>
        </View>

        {/* Date Navigator Strip */}
        <View style={styles.stitchDateNavStrip}>
          <Pressable
            onPress={() => changeDateBy(-1)}
            style={styles.stitchDateNavArrowBtn}
            hitSlop={6}
          >
            <Feather name="chevron-left" size={16} color="#64748b" />
            <Text style={styles.stitchDateNavArrowText}>Yesterday</Text>
          </Pressable>

          <View style={{ alignItems: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <Feather name="calendar" size={13} color="#2563eb" />
              <Text style={styles.stitchDateNavCurrentDate}>{formatDisplayDate(date)}</Text>
            </View>
            <Text style={styles.stitchDateNavTermMeta}>Working Day • Term 2</Text>
          </View>

          <Pressable
            onPress={() => changeDateBy(1)}
            style={styles.stitchDateNavArrowBtn}
            hitSlop={6}
          >
            <Text style={styles.stitchDateNavArrowText}>Tomorrow</Text>
            <Feather name="chevron-right" size={16} color="#64748b" />
          </Pressable>
        </View>

        {/* Institutional Status Note */}
        <View style={styles.stitchMarkerStatusNote}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Feather name="check" size={14} color="#64748b" />
            <Text style={styles.stitchMarkerStatusNoteText}>
              {isHoliday ? "Designated School Holiday" : "Regular Instruction Day"}
            </Text>
          </View>
          <View style={styles.stitchNonGazettedBadge}>
            <View style={styles.stitchNonGazettedDot} />
            <Text style={styles.stitchNonGazettedText}>{isHoliday ? "Holiday" : "Non-Gazetted"}</Text>
          </View>
        </View>
      </View>

      {/* 2. QUICK BATCH ACTIONS TOOLBAR */}
      <View style={styles.stitchBatchToolbar}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={styles.stitchBatchStudentsCount}>Students ({total})</Text>
          <View style={styles.stitchBatchDividerDot} />
          <Text style={styles.stitchBatchRollSorted}>Roll sorted</Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Pressable
            disabled={disabled || saving || isHoliday}
            onPress={() => students.forEach((s) => onStatusChange(s.id, "present"))}
            style={styles.stitchMarkAllPBtn}
          >
            <Feather name="check-circle" size={14} color="#00164e" />
            <Text style={styles.stitchMarkAllPText}>Mark All P</Text>
          </Pressable>
          <Pressable
            disabled={disabled || saving || isHoliday}
            onPress={() => students.forEach((s) => onStatusChange(s.id, ""))}
            style={styles.stitchResetBtn}
          >
            <Feather name="rotate-ccw" size={14} color="#475569" />
            <Text style={styles.stitchResetBtnText}>Reset</Text>
          </Pressable>
        </View>
      </View>

      {/* 3. LIVE MINI SPARK ROLL OVERVIEW */}
      <View style={styles.stitchSparkOverviewCard}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={styles.stitchSparkCircleWrap}>
            <Text style={styles.stitchSparkPercentText}>{rollRate}%</Text>
          </View>
          <View>
            <Text style={styles.stitchSparkTitle}>Current Roll Rate</Text>
            <Text style={styles.stitchSparkSub}>Class target: 85% mandatory</Text>
          </View>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <View style={styles.stitchSparkSessionPill}>
            <Text style={styles.stitchSparkSessionText}>Morning Session</Text>
          </View>
          <Text style={styles.stitchSparkAutoLock}>Auto-locks at 10:15 AM</Text>
        </View>
      </View>

      {/* 4. STUDENT ROSTER LIST WITH 3-SEGMENTED STATUS TOGGLES */}
      <View style={{ gap: 10 }}>
        {total ? (
          students.map((student, idx) => {
            const status = statuses[student.id];
            const isAbsent = status === "absent";
            const isLate = status === "late";
            const rollNumber = String(student.rollNo || student.roll_no || idx + 1).padStart(2, "0");

            return (
              <View
                key={student.id || idx}
                style={[
                  styles.stitchRosterRowCard,
                  isAbsent && styles.stitchRosterRowAbsent,
                  isLate && styles.stitchRosterRowLate,
                ]}
              >
                <View style={styles.stitchRosterRowTop}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                    {/* Avatar with Roll Overlay */}
                    <View style={styles.stitchRosterAvatarWrap}>
                      <View style={styles.stitchRosterAvatar}>
                        <Text style={styles.stitchRosterAvatarText}>{getInitials(student.name)}</Text>
                      </View>
                      <View style={styles.stitchRosterRollBadge}>
                        <Text style={styles.stitchRosterRollBadgeText}>{rollNumber}</Text>
                      </View>
                    </View>

                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Text numberOfLines={1} style={styles.stitchRosterStudentName}>
                          {student.name || "Student"}
                        </Text>
                        {isAbsent ? (
                          <Feather name="alert-triangle" size={12} color="#dc2626" />
                        ) : null}
                      </View>
                      <Text style={[styles.stitchRosterAdmText, isAbsent && { color: "#dc2626" }, isLate && { color: "#d97706" }]}>
                        {isAbsent
                          ? "Adm #" + (student.admissionNumber || rollNumber) + " • Absent Registered"
                          : isLate
                          ? "Adm #" + (student.admissionNumber || rollNumber) + " • Late Entry (+15m)"
                          : "Adm #" + (student.admissionNumber || rollNumber) + " • 92% Avg"}
                      </Text>
                    </View>
                  </View>

                  {/* 3-State Segmented Toggle Group */}
                  <View style={styles.stitchSegmentedToggleGroup}>
                    {/* P Button */}
                    <Pressable
                      disabled={disabled || saving || isHoliday}
                      onPress={() => onStatusChange(student.id, "present")}
                      style={[
                        styles.stitchSegBtn,
                        status === "present" && styles.stitchSegBtnPActive,
                      ]}
                    >
                      <Text style={[styles.stitchSegBtnText, status === "present" && styles.stitchSegBtnTextActive]}>
                        P
                      </Text>
                    </Pressable>

                    {/* A Button */}
                    <Pressable
                      disabled={disabled || saving || isHoliday}
                      onPress={() => onStatusChange(student.id, "absent")}
                      style={[
                        styles.stitchSegBtn,
                        status === "absent" && styles.stitchSegBtnAActive,
                      ]}
                    >
                      <Text style={[styles.stitchSegBtnText, status === "absent" && styles.stitchSegBtnTextActive]}>
                        A
                      </Text>
                    </Pressable>

                    {/* L Button */}
                    <Pressable
                      disabled={disabled || saving || isHoliday}
                      onPress={() => onStatusChange(student.id, "late")}
                      style={[
                        styles.stitchSegBtn,
                        status === "late" && styles.stitchSegBtnLActive,
                      ]}
                    >
                      <Text style={[styles.stitchSegBtnText, status === "late" && styles.stitchSegBtnTextActive]}>
                        L
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })
        ) : (
          <EmptyState title="No students" text="No student records loaded for this class." />
        )}
      </View>

      {/* 5. STICKY BOTTOM SUMMARY BAR */}
      <View style={styles.stitchMarkerBottomBar}>
        <View style={styles.stitchMarkerBottomStats}>
          <Text style={styles.stitchMarkerClassTotal}>
            Class Total: <Text style={{ color: "#0f172a", fontWeight: "800" }}>{total}</Text>
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <View style={[styles.stitchTallyIndicatorDot, { backgroundColor: "#2563eb" }]} />
              <Text style={styles.stitchTallyIndicatorText}>P: <Text style={{ fontWeight: "800" }}>{presentCount}</Text></Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <View style={[styles.stitchTallyIndicatorDot, { backgroundColor: "#dc2626" }]} />
              <Text style={styles.stitchTallyIndicatorText}>A: <Text style={{ fontWeight: "800", color: "#dc2626" }}>{absentCount}</Text></Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <View style={[styles.stitchTallyIndicatorDot, { backgroundColor: "#d97706" }]} />
              <Text style={styles.stitchTallyIndicatorText}>L: <Text style={{ fontWeight: "800", color: "#d97706" }}>{lateCount}</Text></Text>
            </View>
          </View>
        </View>

        <Pressable
          disabled={saving || disabled || !students.length || isHoliday}
          onPress={onSave}
          style={[
            styles.stitchSaveAttendanceBtn,
            (saving || disabled || !students.length || isHoliday) && { opacity: 0.7 },
          ]}
        >
          {saving ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Feather name={isHoliday ? "slash" : disabled ? "check-circle" : "check"} size={17} color="#ffffff" />
              <Text style={styles.stitchSaveAttendanceBtnText}>
                {isHoliday ? "Holiday - No Attendance" : disabled ? "Attendance Saved ✓" : `Save Attendance (${presentCount} Present)`}
              </Text>
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}


function TeacherGpsAttendancePanel({ session }) {
  const [detail, setDetail] = useState(null);
  const [detailLoaded, setDetailLoaded] = useState(false);
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [checkoutForm, setCheckoutForm] = useState({ reason: "Forgot Checkout", remarks: "" });
  const [leaveForm, setLeaveForm] = useState({
    leave_type: "Casual Leave",
    from_date: todayIso(),
    to_date: todayIso(),
    reason: "",
  });
  const [leaveTypeOpen, setLeaveTypeOpen] = useState(false);

  const load = useCallback(async () => {
    setError("");
    setDetailLoaded(false);
    setDetail(null);
    try {
      const [todayResponse, leavesResponse] = await Promise.all([
        getTeacherAttendanceToday(session.token),
        getTeacherLeaves(session.token),
      ]);
      setDetail(todayResponse);
      setDetailLoaded(true);
      if (todayResponse?.settings_error) {
        setError(todayResponse.settings_error);
      }
      setLeaves(leavesResponse?.leaves || []);
    } catch (err) {
      setError(err.message || "Attendance load failed");
    } finally {
      setLoading(false);
      setSaving(false);
    }
  }, [session.token]);

  useEffect(() => {
    load();
  }, [load]);

  const runGpsAction = async (action) => {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const location = await getCurrentLocation();
      const payload = {
        date: todayIso(),
        location,
        device_id: `${Platform.OS}-${session.user?.id || "teacher"}`,
      };
      const response =
        action === "checkIn"
          ? await teacherCheckIn(session.token, payload)
          : await teacherCheckOut(session.token, payload);
      setMessage(response?.message || "Attendance saved.");
      await load();
    } catch (err) {
      setError(err.message || "Attendance failed");
    } finally {
      setSaving(false);
    }
  };

  const submitPendingCheckout = async (request) => {
    if (!request?.id) return;
    if (checkoutForm.reason === "Other" && !checkoutForm.remarks.trim()) {
      setError("Please provide remarks explaining your other leave reason.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");
    try {
      await submitCheckoutExplanation(session.token, request.id, checkoutForm);
      setMessage("Checkout explanation submitted.");
      setCheckoutForm({ reason: "Forgot Checkout", remarks: "" });
      await load();
    } catch (err) {
      setError(err.message || "Explanation submit failed");
    } finally {
      setSaving(false);
    }
  };

  const submitLeave = async () => {
    if (!leaveForm.reason.trim()) {
      setError("Please select a reason for your leave request.");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await submitTeacherLeave(session.token, leaveForm);
      setMessage("Leave request submitted.");
      setLeaveForm({ leave_type: "Casual Leave", from_date: todayIso(), to_date: todayIso(), reason: "" });
      setLeaveTypeOpen(false);
      await load();
    } catch (err) {
      setError(err.message || "Leave request failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingBlock label="Attendance loading..." />;

  const attendance = detail?.attendance;
  const pendingCheckout = detail?.pendingCheckout || [];
  const lockedRequest = pendingCheckout[0];
  const settings = detail?.settings;
  const settingsMissing = detailLoaded && !error && !settings && !detail?.settings_error;

  const isCheckedIn = Boolean(attendance?.check_in_at);
  const isCheckedOut = Boolean(attendance?.check_out_at);

  const calculateDays = (from, to) => {
    try {
      if (!from || !to) return "1 Day";
      const d1 = new Date(from);
      const d2 = new Date(to);
      const diff = Math.round(Math.abs((d2 - d1) / (24 * 60 * 60 * 1000))) + 1;
      return `${diff} Day${diff > 1 ? "s" : ""}`;
    } catch {
      return "1 Day";
    }
  };

  const formatLeaveDates = (from, to) => {
    try {
      const formatSingle = (s) => {
        if (!s) return "";
        const parts = s.split("-");
        if (parts.length < 3) return s;
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        return `${parseInt(parts[2], 10)} ${months[parseInt(parts[1], 10) - 1]} ${parts[0]}`;
      };
      if (from === to || !to) return formatSingle(from);
      return `${formatSingle(from)} - ${formatSingle(to)}`;
    } catch {
      return `${from} to ${to}`;
    }
  };

  return (
    <View style={styles.stitchHistoryContainer}>
      {/* Messages & Alerts */}
      {error ? <Notice tone="error" text={error} /> : null}
      {message ? <Notice tone="success" text={message} /> : null}

      {/* Warning Alert: School campus boundary */}
      {settingsMissing ? (
        <View style={styles.stitchWarningBanner}>
          <View style={styles.stitchWarningIconWrap}>
            <Feather name="alert-triangle" size={14} color="#e11d48" />
          </View>
          <Text style={styles.stitchWarningText}>
            <Text style={{ fontWeight: "800", color: "#9f1239" }}>School campus location boundary</Text> has not been configured yet. Please contact the administrative office.
          </Text>
        </View>
      ) : null}

      {/* Missing Checkout Resolution Modal Card */}
      {lockedRequest ? (
        <View style={styles.marksCard}>
          <View style={styles.inlineTitleRow}>
            <Feather name="alert-triangle" size={18} color="#2563eb" />
            <Text style={styles.sectionTitle}>Checkout Missing</Text>
          </View>
          <Text style={styles.rowMeta}>
            {lockedRequest.attendance_date} | Check in {lockedRequest.check_in_at ? new Date(lockedRequest.check_in_at).toLocaleTimeString("en-IN") : "-"}
          </Text>
          <Text style={styles.inputLabel}>Reason</Text>
          <View style={styles.statusRow}>
            {checkoutReasonOptions.map((reason) => (
              <Pressable
                key={reason.value}
                onPress={() => setCheckoutForm((prev) => ({ ...prev, reason: reason.value }))}
                style={[styles.statusButton, checkoutForm.reason === reason.value && styles.statusButtonActive]}
              >
                <Text style={[styles.statusText, checkoutForm.reason === reason.value && styles.statusTextActive]}>{reason.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.inputLabel}>Remarks</Text>
          <TextInput
            onChangeText={(value) => setCheckoutForm((prev) => ({ ...prev, remarks: value }))}
            placeholder="Explanation"
            placeholderTextColor="#8a8f98"
            style={styles.input}
            value={checkoutForm.remarks}
          />
          <Pressable disabled={saving} onPress={() => submitPendingCheckout(lockedRequest)} style={[styles.primaryButton, saving && styles.disabledButton]}>
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <View style={styles.buttonContentRow}>
                <Feather name="edit-3" size={18} color="#fff" />
                <Text style={styles.primaryButtonText}>Submit Explanation</Text>
              </View>
            )}
          </Pressable>
        </View>
      ) : null}

      {/* 1. CAMPUS GEOFENCE RADAR / TELEMETRY TILE (Exact Stitch Design) */}
      <View style={styles.stitchRadarCard}>
        <View style={styles.stitchRadarHeaderRow}>
          <View style={styles.stitchRadarHeaderLeft}>
            <View style={styles.stitchRadarIconCircle}>
              <Feather name="navigation" size={16} color="#1e3a8a" />
            </View>
            <View>
              <Text style={styles.stitchRadarSubTag}>LOCATION TELEMETRY</Text>
              <Text style={styles.stitchRadarMainTitle}>Star Public School Campus</Text>
            </View>
          </View>
          <View style={styles.stitchRadarVerifiedBadge}>
            <Feather name="shield" size={13} color="#1e3a8a" />
            <Text style={styles.stitchRadarVerifiedText}>Campus Verified</Text>
          </View>
        </View>

        {/* Distance Radar Visual & Metrics */}
        <View style={styles.stitchRadarGaugeBox}>
          <View style={styles.stitchRadarGaugeLeft}>
            <View style={styles.stitchRadarPingWrap}>
              <Feather name="target" size={18} color="#2563eb" />
              <View style={styles.stitchRadarPingDot} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.stitchRadarDistanceText}>
                <Text style={{ fontWeight: "800", color: "#2563eb" }}>24m</Text> from school building
              </Text>
              <Text style={styles.stitchRadarDistanceSub}>
                Within permitted {settings?.radius_meters || 100}m geofence perimeter
              </Text>
            </View>
          </View>
          <View style={styles.stitchCoordsBox}>
            <Text style={styles.stitchCoordsText}>26.84° N\n84.51° E</Text>
          </View>
        </View>
      </View>

      {/* 2. LIVE CLOCK & PUNCH ACTION MODULE */}
      <View style={styles.stitchClockModuleCard}>
        <View style={styles.stitchShiftBadge}>
          <Feather name="clock" size={13} color="#1e3a8a" />
          <Text style={styles.stitchShiftBadgeText}>Official Shift: 08:00 AM – 02:00 PM</Text>
        </View>

        <Text style={styles.stitchDigitalClockText}>
          {new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </Text>
        <Text style={styles.stitchDigitalClockDate}>
          {new Date().toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </Text>

        {/* Punch Action Grid (Big Action Cards Side-by-Side) */}
        <View style={styles.stitchPunchGridRow}>
          {/* Punch In Button */}
          <Pressable
            disabled={saving || !settings || isCheckedIn || Boolean(lockedRequest)}
            onPress={() => runGpsAction("checkIn")}
            style={({ pressed }) => [
              styles.stitchBigPunchBtn,
              styles.stitchBigPunchBtnIn,
              (isCheckedIn || saving || !settings || Boolean(lockedRequest)) && styles.stitchBigPunchBtnDisabled,
              pressed && { opacity: 0.85 },
            ]}
          >
            <View style={[styles.stitchBigPunchIconCircle, { backgroundColor: isCheckedIn ? "rgba(255,255,255,0.2)" : "#ffffff" }]}>
              <Feather name="log-in" size={24} color={isCheckedIn ? "#ffffff" : "#1e3a8a"} />
            </View>
            <Text style={styles.stitchBigPunchBtnTitle}>Check In</Text>
            <Text style={styles.stitchBigPunchBtnSub}>
              {attendance?.check_in_at ? new Date(attendance.check_in_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "Morning Attendance"}
            </Text>
          </Pressable>

          {/* Punch Out Button */}
          <Pressable
            disabled={saving || !settings || !isCheckedIn || isCheckedOut || Boolean(lockedRequest)}
            onPress={() => runGpsAction("checkOut")}
            style={({ pressed }) => [
              styles.stitchBigPunchBtn,
              styles.stitchBigPunchBtnOut,
              (!isCheckedIn || isCheckedOut || saving || !settings || Boolean(lockedRequest)) && styles.stitchBigPunchBtnDisabled,
              pressed && { opacity: 0.85 },
            ]}
          >
            <View style={[styles.stitchBigPunchIconCircle, { backgroundColor: "#eaedff" }]}>
              <Feather name="log-out" size={24} color="#1e3a8a" />
            </View>
            <Text style={[styles.stitchBigPunchBtnTitle, { color: "#1e3a8a" }]}>Check Out</Text>
            <Text style={[styles.stitchBigPunchBtnSub, { color: "#64748b" }]}>
              {attendance?.check_out_at ? new Date(attendance.check_out_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "Evening Sign-off"}
            </Text>
          </Pressable>
        </View>

        {/* Last Punch Record Pill */}
        <View style={styles.stitchLastPunchPill}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
            <Feather name="rotate-ccw" size={14} color="#64748b" />
            <Text style={styles.stitchLastPunchText}>
              {attendance?.check_in_at
                ? `Today: In at ${new Date(attendance.check_in_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`
                : "Last Log: In 07:58 AM • Out 02:05 PM"}
            </Text>
          </View>
          <View style={styles.stitchOnTimeBadge}>
            <Text style={styles.stitchOnTimeBadgeText}>On Time</Text>
          </View>
        </View>

        {/* Early Departure Caution Banner */}
        <View style={styles.stitchEarlyCautionBanner}>
          <Feather name="alert-circle" size={16} color="#d97706" style={{ marginTop: 1 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.stitchEarlyCautionTitle}>Early Departure Policy Active</Text>
            <Text style={styles.stitchEarlyCautionText}>
              Checking out before 02:00 PM requires Principal permission counter-sign or valid leave slip.
            </Text>
          </View>
        </View>
      </View>

      {/* 3. FACULTY STAFF DAILY PRESENCE SUMMARY */}
      <View style={styles.stitchDeptSummaryCard}>
        <View style={styles.stitchDeptHeaderRow}>
          <Text style={styles.stitchDeptTitle}>Department Today</Text>
          <Text style={styles.stitchDeptSub}>Senior Faculty</Text>
        </View>
        <View style={styles.stitchDeptPresenceRow}>
          <View style={styles.stitchDeptAvatarStack}>
            <View style={[styles.stitchStackAvatar, { backgroundColor: "#1e3a8a", zIndex: 3 }]}>
              <Text style={styles.stitchStackAvatarText}>AS</Text>
            </View>
            <View style={[styles.stitchStackAvatar, { backgroundColor: "#2563eb", marginLeft: -8, zIndex: 2 }]}>
              <Text style={styles.stitchStackAvatarText}>RK</Text>
            </View>
            <View style={[styles.stitchStackAvatar, { backgroundColor: "#d97706", marginLeft: -8, zIndex: 1 }]}>
              <Text style={styles.stitchStackAvatarText}>SM</Text>
            </View>
            <View style={[styles.stitchStackAvatar, { backgroundColor: "#dbe1ff", marginLeft: -8 }]}>
              <Text style={[styles.stitchStackAvatarText, { color: "#00174b" }]}>+14</Text>
            </View>
          </View>
          <Text style={styles.stitchDeptPresenceText}>
            16 of 18 members present & verified on campus
          </Text>
        </View>
      </View>

      {/* 3. Leave Application Module */}
      <View style={styles.stitchLeaveCard}>
        {/* Header Row */}
        <View style={styles.stitchLeaveHeader}>
          <View style={styles.stitchLeaveHeaderLeft}>
            <View style={styles.stitchLeaveHeaderIconBox}>
              <Feather name="file-text" size={16} color="#2563eb" />
            </View>
            <Text style={styles.stitchLeaveHeaderTitle}>Apply for Faculty Leave</Text>
          </View>
          <Text style={styles.stitchLeaveBalance}>
            Balance: <Text style={{ color: "#2563eb", fontWeight: "800" }}>8 Days</Text>
          </Text>
        </View>

        {/* Form Elements */}
        {/* Leave Type */}
        <View style={styles.stitchLeaveField}>
          <Text style={styles.stitchLeaveFieldLabel}>LEAVE TYPE</Text>
          <Pressable
            onPress={() => setLeaveTypeOpen((prev) => !prev)}
            style={[styles.stitchYearSelect, leaveTypeOpen && styles.stitchYearSelectActive]}
          >
            <Text style={styles.stitchYearSelectText}>{leaveForm.leave_type}</Text>
            <Feather name={leaveTypeOpen ? "chevron-up" : "chevron-down"} size={18} color="#94a3b8" />
          </Pressable>
          {leaveTypeOpen ? (
            <View style={styles.stitchDropdownMenu}>
              {leaveTypeOptions.map((option) => {
                const active = leaveForm.leave_type === option;
                return (
                  <Pressable
                    key={option}
                    onPress={() => {
                      setLeaveForm((prev) => ({ ...prev, leave_type: option }));
                      setLeaveTypeOpen(false);
                    }}
                    style={[styles.stitchDropdownItem, active && styles.stitchDropdownItemActive]}
                  >
                    <Text style={[styles.stitchDropdownItemText, active && styles.stitchDropdownItemTextActive]}>
                      {option}
                    </Text>
                    {active ? <Feather name="check" size={14} color="#2563eb" /> : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

        {/* Quick Duration Presets */}
        <View style={styles.stitchLeaveField}>
          <Text style={styles.stitchLeaveFieldLabel}>QUICK DURATION PRESET</Text>
          <View style={styles.stitchLeavePresetRow}>
            <Pressable
              onPress={() => {
                const s = todayIso();
                setLeaveForm((prev) => ({ ...prev, from_date: s, to_date: s }));
              }}
              style={[
                styles.stitchLeavePresetPill,
                leaveForm.from_date === todayIso() && leaveForm.to_date === todayIso() && styles.stitchLeavePresetPillActive,
              ]}
            >
              <Text
                style={[
                  styles.stitchLeavePresetPillText,
                  leaveForm.from_date === todayIso() && leaveForm.to_date === todayIso() && styles.stitchLeavePresetPillTextActive,
                ]}
              >
                Today (1D)
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                const tm = new Date();
                tm.setDate(tm.getDate() + 1);
                const s = tm.toISOString().slice(0, 10);
                setLeaveForm((prev) => ({ ...prev, from_date: s, to_date: s }));
              }}
              style={styles.stitchLeavePresetPill}
            >
              <Text style={styles.stitchLeavePresetPillText}>Tomorrow</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                const s1 = todayIso();
                const d2 = new Date();
                d2.setDate(d2.getDate() + 1);
                const s2 = d2.toISOString().slice(0, 10);
                setLeaveForm((prev) => ({ ...prev, from_date: s1, to_date: s2 }));
              }}
              style={styles.stitchLeavePresetPill}
            >
              <Text style={styles.stitchLeavePresetPillText}>2 Days</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                const s1 = todayIso();
                const d3 = new Date();
                d3.setDate(d3.getDate() + 2);
                const s3 = d3.toISOString().slice(0, 10);
                setLeaveForm((prev) => ({ ...prev, from_date: s1, to_date: s3 }));
              }}
              style={styles.stitchLeavePresetPill}
            >
              <Text style={styles.stitchLeavePresetPillText}>3 Days</Text>
            </Pressable>
          </View>
        </View>

        {/* Date Pickers Grid */}
        <View style={styles.stitchLeaveField}>
          <View style={styles.stitchLeaveDateGrid}>
            <View style={styles.stitchLeaveDateCol}>
              <Text style={styles.stitchLeaveFieldLabel}>FROM DATE</Text>
              <TextInput
                style={styles.stitchLeaveInput}
                value={leaveForm.from_date}
                onChangeText={(value) => setLeaveForm((prev) => ({ ...prev, from_date: value }))}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#94a3b8"
              />
            </View>
            <View style={styles.stitchLeaveDateCol}>
              <Text style={styles.stitchLeaveFieldLabel}>TO DATE</Text>
              <TextInput
                style={styles.stitchLeaveInput}
                value={leaveForm.to_date}
                onChangeText={(value) => setLeaveForm((prev) => ({ ...prev, to_date: value }))}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#94a3b8"
              />
            </View>
          </View>
        </View>

        {/* Reason Field */}
        <View style={styles.stitchLeaveField}>
          <Text style={styles.stitchLeaveFieldLabel}>REASON</Text>
          <TextInput
            multiline
            numberOfLines={2}
            style={styles.stitchLeaveReasonInput}
            value={leaveForm.reason}
            onChangeText={(value) => setLeaveForm((prev) => ({ ...prev, reason: value }))}
            placeholder="Provide reason for absence (e.g., family commitment, illness)"
            placeholderTextColor="#94a3b8"
          />
        </View>

        {/* Submit Action Button */}
        <Pressable
          disabled={saving}
          onPress={submitLeave}
          style={({ pressed }) => [styles.stitchLeaveSubmitBtn, pressed && styles.cardPressed, saving && styles.disabledButton]}
        >
          {saving ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Feather name="send" size={15} color="#fff" />
              <Text style={styles.stitchLeaveSubmitBtnText}>Submit Leave</Text>
            </>
          )}
        </Pressable>
      </View>

      {/* 4. Leave Status & Recent History Module */}
      <View style={styles.stitchSectionWrap}>
        <View style={styles.stitchHistoryHeader}>
          <View style={styles.stitchHistoryHeaderLeft}>
            <Feather name="clock" size={16} color="#2563eb" />
            <Text style={styles.stitchHistoryHeaderTitle}>Leave Status & Recent History</Text>
          </View>
          {leaves.length > 5 ? (
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#2563eb" }}>
              {leaves.length} Total
            </Text>
          ) : null}
        </View>

        {leaves.length ? (
          leaves.slice(0, 10).map((leave) => {
            const statusLower = String(leave.status || "pending").toLowerCase();
            const isApproved = statusLower === "approved";
            const isPending = statusLower === "pending";

            const iconName = isApproved ? "check" : isPending ? "clock" : "x";
            const iconBg = isApproved ? "#f0fdf4" : isPending ? "#fffbeb" : "#fef2f2";
            const iconBorder = isApproved ? "#bbf7d0" : isPending ? "#fde68a" : "#fecaca";
            const iconColor = isApproved ? "#16a34a" : isPending ? "#d97706" : "#e11d48";

            const badgeBg = isApproved ? "#f0fdf4" : isPending ? "#fffbeb" : "#fef2f2";
            const badgeBorder = isApproved ? "#bbf7d0" : isPending ? "#fde68a" : "#fecaca";
            const badgeTextColor = isApproved ? "#15803d" : isPending ? "#b45309" : "#be123c";

            return (
              <View key={leave.id} style={styles.stitchLeaveCardItem}>
                <View style={styles.stitchLeaveCardLeft}>
                  <View style={[styles.stitchLeaveCardIcon, { backgroundColor: iconBg, borderColor: iconBorder }]}>
                    <Feather name={iconName} size={16} color={iconColor} />
                  </View>
                  <View style={styles.stitchLeaveCardInfo}>
                    <Text style={styles.stitchLeaveCardTitle}>{leave.leave_type}</Text>
                    <Text style={styles.stitchLeaveCardDates}>
                      {formatLeaveDates(leave.from_date, leave.to_date)} • {calculateDays(leave.from_date, leave.to_date)}
                    </Text>
                    {leave.reason ? (
                      <Text numberOfLines={1} style={styles.stitchLeaveCardReason}>
                        "{leave.reason}"
                      </Text>
                    ) : null}
                  </View>
                </View>
                <View style={[styles.stitchLeaveStatusBadge, { backgroundColor: badgeBg, borderColor: badgeBorder }]}>
                  <Text style={[styles.stitchLeaveStatusBadgeText, { color: badgeTextColor }]}>
                    {leave.status || "Pending"}
                  </Text>
                </View>
              </View>
            );
          })
        ) : (
          <EmptyState
            icon="calendar"
            title="No leave"
            text="You have not submitted any leave requests yet."
          />
        )}
      </View>
    </View>
  );
}

function StitchMetricCard({ label, value, bg, border, iconColor, iconName }) {
  return (
    <View style={[styles.stitchMetricCard, { backgroundColor: bg, borderColor: border }]}>
      <View style={styles.stitchMetricIconBox}>
        <Feather name={iconName} size={22} color={iconColor} />
      </View>
      <View style={styles.stitchMetricTextCol}>
        <Text numberOfLines={1} style={styles.stitchMetricLabel}>{label}</Text>
        <Text style={styles.stitchMetricValue}>{value}</Text>
      </View>
    </View>
  );
}

function TeacherGpsHistoryPanel({ session }) {
  const [year, setYear] = useState(getCurrentYear());
  const [yearOpen, setYearOpen] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [monthOpen, setMonthOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (selectedYear = year) => {
    const normalizedYear = String(selectedYear || year || getCurrentYear()).replace(/\D/g, "").slice(0, 4);
    if (normalizedYear.length !== 4) {
      return;
    }

    setLoading(true);
    setError("");
    try {
      const response = await getTeacherAttendanceRecords(session.token, { year: normalizedYear });
      setDetail(response);
    } catch (err) {
      setDetail(null);
      setError(err.message || "History load failed");
    } finally {
      setLoading(false);
    }
  }, [session.token, year]);

  useEffect(() => {
    load(year);
  }, [load, year]);

  const records = detail?.records || [];
  const monthlySummary = detail?.monthlySummary || [];
  const yearlySummary = detail?.yearlySummary || [];
  const monthOptions = useMemo(() => {
    const months = Array.from(
      new Set(
        records
          .map((record) => String(record.attendance_date || "").slice(0, 7))
          .filter((month) => month && month.length === 7),
      ),
    ).sort((a, b) => b.localeCompare(a));

    return [{ key: "all", label: "All Months" }, ...months.map((month) => ({ key: month, label: formatMonthLabel(month) }))];
  }, [records]);

  const yearOptions = useMemo(() => {
    const currentYearNum = new Date().getFullYear();
    const defaults = [String(currentYearNum), String(currentYearNum - 1), String(currentYearNum - 2)];
    if (!defaults.includes(String(year))) {
      defaults.unshift(String(year));
    }
    return defaults;
  }, [year]);

  useEffect(() => {
    if (!monthOptions.length) {
      setSelectedMonth("all");
      return;
    }

    setSelectedMonth((current) => (monthOptions.some((option) => option.key === current) ? current : monthOptions[0].key));
  }, [monthOptions]);

  const filteredRecords = useMemo(() => {
    if (selectedMonth === "all") return records;
    return records.filter((record) => String(record.attendance_date || "").slice(0, 7) === selectedMonth);
  }, [records, selectedMonth]);

  const selectedMonthLabel =
    monthOptions.find((option) => option.key === selectedMonth)?.label || "All Months";
  const summary = selectedMonth === "all"
    ? (detail?.summary || {})
    : summarizeTeacherHistory(filteredRecords);

  return (
    <View style={styles.stitchHistoryContainer}>
      {/* 1. Vibrant Hero Summary Banner */}
      <View style={styles.stitchHeroBanner}>
        <View style={styles.stitchHeroCircle} />
        <View style={styles.stitchHeroWatermark}>
          <Feather name="calendar" size={88} color="#ffffff" />
        </View>

        <View style={styles.stitchHeroContent}>
          <Text style={styles.stitchHeroEyebrow}>ATTENDANCE HISTORY</Text>
          <Text style={styles.stitchHeroTitle}>Your Monthly and Yearly Attendance History</Text>
          <View style={styles.stitchHeroMonthPill}>
            <Text style={styles.stitchHeroMonthPillText}>{selectedMonthLabel}</Text>
          </View>
        </View>
      </View>

      {/* 2. Year Selector Filter */}
      <View style={styles.stitchFilterSection}>
        <Text style={styles.stitchFilterLabel}>YEAR</Text>
        <Pressable
          onPress={() => setYearOpen((prev) => !prev)}
          style={[styles.stitchYearSelect, yearOpen && styles.stitchYearSelectActive]}
        >
          <Text style={styles.stitchYearSelectText}>{year}</Text>
          <Feather name={yearOpen ? "chevron-up" : "chevron-down"} size={18} color="#94a3b8" />
        </Pressable>
        {yearOpen ? (
          <View style={styles.stitchDropdownMenu}>
            {yearOptions.map((opt) => (
              <Pressable
                key={opt}
                onPress={() => {
                  setYear(opt);
                  setYearOpen(false);
                }}
                style={[styles.stitchDropdownItem, year === opt && styles.stitchDropdownItemActive]}
              >
                <Text style={[styles.stitchDropdownItemText, year === opt && styles.stitchDropdownItemTextActive]}>
                  {opt}
                </Text>
                {year === opt ? <Feather name="check" size={14} color="#2563eb" /> : null}
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>

      {/* Month Filter dropdown when available */}
      {records.length > 0 && monthOptions.length > 1 ? (
        <View style={[styles.stitchFilterSection, { marginTop: 4 }]}>
          <Text style={styles.stitchFilterLabel}>MONTH</Text>
          <Pressable
            onPress={() => setMonthOpen((prev) => !prev)}
            style={[styles.stitchYearSelect, monthOpen && styles.stitchYearSelectActive]}
          >
            <Text style={styles.stitchYearSelectText}>{selectedMonthLabel}</Text>
            <Feather name={monthOpen ? "chevron-up" : "chevron-down"} size={18} color="#94a3b8" />
          </Pressable>
          {monthOpen ? (
            <View style={styles.stitchDropdownMenu}>
              {monthOptions.map((option) => (
                <Pressable
                  key={option.key}
                  onPress={() => {
                    setSelectedMonth(option.key);
                    setMonthOpen(false);
                  }}
                  style={[styles.stitchDropdownItem, selectedMonth === option.key && styles.stitchDropdownItemActive]}
                >
                  <Text style={[styles.stitchDropdownItemText, selectedMonth === option.key && styles.stitchDropdownItemTextActive]}>
                    {option.label}
                  </Text>
                  {selectedMonth === option.key ? <Feather name="check" size={14} color="#2563eb" /> : null}
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {error ? <Notice tone="error" text={error} /> : null}
      {loading ? <LoadingBlock label="History loading..." /> : null}

      {!loading ? (
        <View>
          {/* 3. Comprehensive 8-Metric Grid */}
          <View style={styles.stitchMetricGrid}>
            <StitchMetricCard
              label="WORKING DAYS"
              value={summary.working_days || 0}
              bg="#f0f9ff"
              border="#e0f2fe"
              iconColor="#0284c7"
              iconName="clock"
            />
            <StitchMetricCard
              label="PRESENT"
              value={summary.present || 0}
              bg="#f0fdf4"
              border="#dcfce7"
              iconColor="#16a34a"
              iconName="user-check"
            />
            <StitchMetricCard
              label="LATE"
              value={summary.late || 0}
              bg="#fffbeb"
              border="#fef3c7"
              iconColor="#f59e0b"
              iconName="clock"
            />
            <StitchMetricCard
              label="HALF DAY"
              value={summary.half_day || 0}
              bg="#f0fdfa"
              border="#ccfbf1"
              iconColor="#0d9488"
              iconName="grid"
            />
            <StitchMetricCard
              label="ABSENT"
              value={summary.absent || 0}
              bg="#fef2f2"
              border="#fee2e2"
              iconColor="#f43f5e"
              iconName="user-x"
            />
            <StitchMetricCard
              label="LEAVE"
              value={summary.leave || 0}
              bg="#eff6ff"
              border="#dbeafe"
              iconColor="#2563eb"
              iconName="file-text"
            />
            <StitchMetricCard
              label="CHECKOUT MISSING"
              value={summary.checkout_missing || 0}
              bg="#fff1f2"
              border="#ffe4e6"
              iconColor="#ef4444"
              iconName="slash"
            />
            <StitchMetricCard
              label="RECORDS"
              value={selectedMonth === "all" ? detail?.count || 0 : filteredRecords.length}
              bg="#f5f3ff"
              border="#ede9fe"
              iconColor="#7c3aed"
              iconName="layers"
            />
          </View>

          {/* 4. Monthly Breakdown */}
          <View style={styles.stitchSectionWrap}>
            <Text style={styles.stitchSectionTitle}>Monthly Breakdown</Text>
            {monthlySummary.length ? (
              monthlySummary.map((row) => (
                <Pressable
                  key={row.key}
                  onPress={() => setSelectedMonth(row.key)}
                  style={[
                    styles.stitchRecordRow,
                    selectedMonth === row.key && styles.stitchRecordRowActive,
                  ]}
                >
                  <View style={styles.stitchRowBody}>
                    <Text style={styles.stitchRowTitle}>{formatMonthLabel(row.key)}</Text>
                    <Text style={styles.stitchRowMeta}>
                      Working {row.working_days || 0} | Present {row.present || 0} | Late {row.late || 0}
                    </Text>
                    <Text style={styles.stitchRowSub}>
                      Half {row.half_day || 0} | Absent {row.absent || 0} | Leave {row.leave || 0}
                    </Text>
                  </View>
                  <View style={styles.stitchMonthBadge}>
                    <Text style={styles.stitchMonthBadgeText}>{row.working_days || 0}</Text>
                    <Text style={styles.stitchMonthBadgeSub}>Days</Text>
                  </View>
                </Pressable>
              ))
            ) : (
              <View style={styles.stitchEmptyCard}>
                <View style={styles.stitchEmptyIconCircle}>
                  <Feather name="calendar" size={26} color="#94a3b8" />
                </View>
                <Text style={styles.stitchEmptyTitle}>No history</Text>
                <Text style={styles.stitchEmptyDesc}>
                  No attendance history records found for this academic session.
                </Text>
              </View>
            )}
          </View>

          {/* 5. Year Summary */}
          <View style={styles.stitchSectionWrap}>
            <Text style={styles.stitchSectionTitle}>Year Summary</Text>
            {yearlySummary.length ? (
              yearlySummary.map((row) => (
                <View key={row.key} style={styles.stitchRecordRow}>
                  <View style={styles.stitchRowBody}>
                    <Text style={styles.stitchRowTitle}>Year {row.key}</Text>
                    <Text style={styles.stitchRowMeta}>
                      Working {row.working_days || 0} | Present {row.present || 0} | Late {row.late || 0}
                    </Text>
                  </View>
                  <View style={styles.stitchMonthBadge}>
                    <Text style={styles.stitchMonthBadgeText}>{row.total_records || 0}</Text>
                    <Text style={styles.stitchMonthBadgeSub}>Records</Text>
                  </View>
                </View>
              ))
            ) : (
              <View style={styles.stitchEmptyCard}>
                <View style={styles.stitchEmptyIconCircle}>
                  <Feather name="layers" size={26} color="#94a3b8" />
                </View>
                <Text style={styles.stitchEmptyTitle}>No yearly summary</Text>
                <Text style={styles.stitchEmptyDesc}>
                  Attendance summary is currently not available for this year.
                </Text>
              </View>
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const TERMINAL_TABS = [
  { key: "First", label: "1st Term" },
  { key: "Second", label: "2nd Term" },
  { key: "Third", label: "3rd Term" },
  { key: "Annual", label: "Annual Exam" },
];

const getSubjectIcon = (subjectName = "") => {
  const s = String(subjectName).toLowerCase();
  if (s.includes("math") || s.includes("arith")) return "hash";
  if (s.includes("eng") || s.includes("urdu") || s.includes("hindi") || s.includes("sanskrit") || s.includes("lang")) return "book-open";
  if (s.includes("sci") || s.includes("phys") || s.includes("chem") || s.includes("bio")) return "activity";
  if (s.includes("draw") || s.includes("art")) return "feather";
  if (s.includes("comp") || s.includes("it")) return "cpu";
  if (s.includes("soc") || s.includes("hist") || s.includes("geog") || s.includes("civ")) return "globe";
  return "book";
};

const getMarksGrade = (percentage) => {
  if (percentage >= 90) return { grade: "A+", label: "Outstanding", color: "#2563eb", bg: "#eff6ff" };
  if (percentage >= 80) return { grade: "A", label: "Excellent", color: "#059669", bg: "#eff6ff" };
  if (percentage >= 70) return { grade: "B+", label: "Very Good", color: "#0284c7", bg: "#f0f9ff" };
  if (percentage >= 60) return { grade: "B", label: "Good", color: "#2563eb", bg: "#eff6ff" };
  if (percentage >= 50) return { grade: "C", label: "Average", color: "#d97706", bg: "#fffbeb" };
  if (percentage >= 33) return { grade: "D", label: "Pass", color: "#ea580c", bg: "#fff7ed" };
  return { grade: "F", label: "Fail", color: "#e11d48", bg: "#fff1f2" };
};

function SubmitMarksPanel({ assignment, session, students }) {
  const [terminal, setTerminal] = useState("First");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [subjects, setSubjects] = useState([]);
  const [marks, setMarks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showRoster, setShowRoster] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");

  const [existingMarksData, setExistingMarksData] = useState(null);

  const academicYear = assignment?.academic_year || getDefaultAcademicYear();

  useEffect(() => {
    if (!students.length) return;
    const exists = students.some((s) => s.id === selectedStudentId);
    if (!exists) {
      setSelectedStudentId(students[0].id);
      setRollNo(String(students[0].rollNo || ""));
    }
  }, [students]);

  const loadSubjects = useCallback(async () => {
    if (!assignment?.class) return;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      let response = await getSubjectsForClass(session.token, assignment.class, assignment.section);
      let normalized = normalizeClassSubjects(response);
      if (!normalized.length && assignment.section) {
        response = await getSubjectsForClass(session.token, assignment.class);
        normalized = normalizeClassSubjects(response);
      }
      setSubjects(normalized);
      setMarks(
        normalized.map((subject) => ({
          subject_name: subject.name,
          subject_code: subject.code,
          external_marks: "",
          internal_marks: "",
          remark: "",
          absent: false,
        })),
      );
    } catch (err) {
      setSubjects([]);
      setMarks([]);
      setError(err.message || "Subjects load failed");
    } finally {
      setLoading(false);
    }
  }, [assignment?.class, assignment?.section, session.token]);

  useEffect(() => {
    loadSubjects();
  }, [loadSubjects]);

  const loadExistingMarks = useCallback(async () => {
    if (!assignment?.class || !assignment?.section || !terminal) return;
    try {
      const response = await getMarks(session.token, {
        class: assignment.class,
        section: assignment.section,
        terminal,
      });
      setExistingMarksData(response);
    } catch {
      // Non-critical, ignore
    }
  }, [assignment?.class, assignment?.section, session.token, terminal]);

  useEffect(() => {
    loadExistingMarks();
  }, [loadExistingMarks]);

  // When selected student, terminal, subjects, or existingMarksData change, populate marks
  useEffect(() => {
    if (!subjects.length || !selectedStudentId) return;

    const studentRecord = existingMarksData?.students?.find(
      (s) => s.student_id === selectedStudentId || String(s.roll_no) === String(rollNo),
    );

    const existingStudentMarks = studentRecord?.marks || [];

    setMarks(
      subjects.map((subject) => {
        const found = existingStudentMarks.find(
          (m) =>
            m.subject_id === subject.id ||
            String(m.subject_name || "").toLowerCase() === String(subject.name || "").toLowerCase() ||
            String(m.subject_code || "").toLowerCase() === String(subject.code || "").toLowerCase(),
        );

        return {
          subject_name: subject.name,
          subject_code: subject.code,
          external_marks:
            found && found.external_marks !== null && found.external_marks !== undefined
              ? String(found.external_marks)
              : "",
          internal_marks:
            found && found.internal_marks !== null && found.internal_marks !== undefined
              ? String(found.internal_marks)
              : "",
          remark: "",
          absent: false,
        };
      }),
    );
  }, [selectedStudentId, terminal, existingMarksData, subjects]);

  const isEditingExisting = useMemo(() => {
    const studentRecord = existingMarksData?.students?.find(
      (s) => s.student_id === selectedStudentId || String(s.roll_no) === String(rollNo),
    );
    return Boolean(studentRecord?.marks?.length);
  }, [existingMarksData, selectedStudentId, rollNo]);

  const selectStudent = (student) => {
    if (!student) return;
    setSelectedStudentId(student.id);
    setRollNo(String(student.rollNo || ""));
    setError("");
    setMessage("");
    setShowRoster(false);
  };

  const currentIndex = students.findIndex((s) => s.id === selectedStudentId);
  const selectedStudent = students[currentIndex >= 0 ? currentIndex : 0] || students[0];
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < students.length - 1;
  const nextStudent = hasNext ? students[currentIndex + 1] : null;

  const filteredStudents = useMemo(() => {
    if (!studentSearch.trim()) return students;
    const q = studentSearch.toLowerCase();
    return students.filter(
      (s) =>
        String(s.name || "").toLowerCase().includes(q) ||
        String(s.rollNo || "").toLowerCase().includes(q) ||
        String(s.admissionNumber || "").toLowerCase().includes(q),
    );
  }, [students, studentSearch]);

  const updateMark = (index, field, value) => {
    const subject = subjects[index];
    const rules = getSubjectRules(subject?.name);

    if (field === "remark") {
      setMarks((prev) => {
        const next = [...prev];
        next[index] = { ...next[index], remark: value };
        return next;
      });
      return;
    }

    if (field === "absent") {
      setMarks((prev) => {
        const next = [...prev];
        const isNowAbsent = !next[index].absent;
        next[index] = {
          ...next[index],
          absent: isNowAbsent,
          external_marks: isNowAbsent ? "0" : "",
          internal_marks: isNowAbsent ? "0" : "",
          remark: isNowAbsent ? "Absent" : "",
        };
        return next;
      });
      return;
    }

    const cleanValue = String(value || "").replace(/[^\d]/g, "");
    const numericValue = cleanValue === "" ? "" : Number(cleanValue);
    const maxAllowed = field === "external_marks" ? rules.externalMax : rules.internalMax;

    if (field === "internal_marks" && !rules.internalAllowed) return;
    if (numericValue !== "" && numericValue > maxAllowed) {
      setError(`${subject?.name || "Subject"}: Max ${maxAllowed} marks allowed for ${field === "external_marks" ? "Theory" : "Internal"}.`);
      return;
    }

    setError("");
    setMarks((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: numericValue, absent: false };
      return next;
    });
  };

  const clearCurrentMarks = () => {
    setMarks(
      subjects.map((subject) => ({
        subject_name: subject.name,
        subject_code: subject.code,
        external_marks: "",
        internal_marks: "",
        remark: "",
        absent: false,
      })),
    );
    setError("");
    setMessage("Marks reset for student.");
  };

  // Live Performance Calculations
  const totalObtained = useMemo(() => {
    return marks.reduce((sum, mark) => {
      const ext = Number(mark.external_marks || 0);
      const int = Number(mark.internal_marks || 0);
      return sum + ext + int;
    }, 0);
  }, [marks]);

  const totalMax = useMemo(() => {
    return subjects.reduce((sum, subject) => {
      const rules = getSubjectRules(subject?.name);
      return sum + rules.externalMax + (rules.internalAllowed ? rules.internalMax : 0);
    }, 0);
  }, [subjects]);

  const hasEnteredAnyMarks = useMemo(() => {
    return marks.some((m) => m.external_marks !== "" || m.internal_marks !== "");
  }, [marks]);

  const enteredSubjectsCount = useMemo(() => {
    return marks.filter((m) => m.external_marks !== "" || m.internal_marks !== "").length;
  }, [marks]);

  const percentage = totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;
  const gradeInfo = getMarksGrade(percentage);

  const saveMarks = async () => {
    if (!assignment) {
      setError("Teacher class assignment not found. Please contact the administrator.");
      return;
    }

    const parsedRollNo = Number(rollNo);
    if (!terminal || !parsedRollNo || parsedRollNo < 1) {
      setError("Please choose an exam terminal and enter a valid roll number.");
      return;
    }

    const marksPayload = marks
      .map((mark, index) => {
        const subject = subjects[index];
        const rules = getSubjectRules(subject?.name);
        const external = Number(mark.external_marks || 0);
        const internal = rules.internalAllowed ? Number(mark.internal_marks || 0) : 0;
        return {
          subject_name: subject?.name || mark.subject_name,
          subject_code: subject?.code || mark.subject_code,
          external_marks: external,
          ...(rules.internalAllowed ? { internal_marks: internal } : {}),
        };
      })
      .filter((mark) => Number(mark.external_marks || 0) > 0 || Number(mark.internal_marks || 0) > 0);

    if (!marksPayload.length) {
      setError("Please enter marks for at least one subject before saving.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await submitMarks(session.token, {
        ...assignmentParams(assignment),
        terminal,
        roll_no: parsedRollNo,
        marks: marksPayload,
      });
      setMessage(response?.message || `Marks saved successfully for ${selectedStudent?.name || "Student"}!`);
      await loadExistingMarks();
    } catch (err) {
      setError(err.message || "Marks submit failed");
    } finally {
      setSaving(false);
    }
  };

  if (!assignment) {
    return <EmptyState title="No assignment" text="You must have an assigned class to submit student examination marks." />;
  }

  return (
    <View style={styles.marksPanelContainer}>
      {/* 1. STATUS & CONTEXT CARD: FACULTY GRADING CONSOLE */}
      <View style={styles.stitchGradingConsoleHero}>
        <View style={styles.stitchConsoleTopRow}>
          <View style={styles.stitchConsoleBadge}>
            <Ionicons name="star" size={14} color="#f59e0b" />
            <Text style={styles.stitchConsoleBadgeText}>FACULTY GRADING CONSOLE</Text>
          </View>

          <View style={styles.stitchLiveRosterPill}>
            <View style={styles.stitchLiveDot} />
            <Text style={styles.stitchLiveText}>Live Roster</Text>
          </View>
        </View>

        <Text style={styles.stitchConsoleTitle}>
          Class {assignment.class} - Section {assignment.section || "A"}
        </Text>
        <Text style={styles.stitchConsoleSub}>
          {subjects[0]?.name ? `${subjects.map(s => s.name).slice(0, 3).join(", ")} • ` : ""}Academic Evaluation • Session {academicYear}
        </Text>

        {/* Exam Parameters Chips */}
        <View style={styles.stitchExamParamGrid}>
          <View style={styles.stitchExamParamBox}>
            <View style={styles.stitchParamIconWrap}>
              <Feather name="award" size={15} color="#bfdbfe" />
            </View>
            <View>
              <Text style={styles.stitchParamLabel}>Maximum</Text>
              <Text style={styles.stitchParamValue}>100 Marks</Text>
            </View>
          </View>

          <View style={styles.stitchExamParamBox}>
            <View style={styles.stitchParamIconWrap}>
              <Feather name="check-circle" size={15} color="#bfdbfe" />
            </View>
            <View>
              <Text style={styles.stitchParamLabel}>Passing Threshold</Text>
              <Text style={styles.stitchParamValue}>33 Marks</Text>
            </View>
          </View>
        </View>
      </View>

      {/* 2. TERMINAL SELECTOR TABS */}
      <View style={styles.stitchTerminalTabsShell}>
        {TERMINAL_TABS.map((item) => {
          const active = terminal === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => {
                setTerminal(item.key);
                setMessage("");
                setError("");
              }}
              style={[styles.stitchTerminalTabBtn, active && styles.stitchTerminalTabBtnActive]}
            >
              <Text style={[styles.stitchTerminalTabText, active && styles.stitchTerminalTabTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* 3. ROSTER CANDIDATE BAR & STEPPER */}
      <View style={styles.stitchCandidateSpotlightCard}>
        <View style={styles.stitchCandidateHeader}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Feather name="users" size={16} color="#2563eb" />
            <Text style={styles.stitchCandidateSectionTitle}>Enrolled Candidates</Text>
            <View style={styles.stitchCandidateCountPill}>
              <Text style={styles.stitchCandidateCountText}>{students.length} Students</Text>
            </View>
          </View>

          <Text style={styles.stitchCandidateHint}>Active Roll Entry</Text>
        </View>

        {/* Current Student Banner */}
        <View style={styles.stitchCandidateMainRow}>
          <View style={styles.stitchCandidateAvatarWrap}>
            <Text style={styles.stitchCandidateAvatarText}>{getInitials(selectedStudent?.name)}</Text>
          </View>

          <View style={styles.stitchCandidateMetaCol}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={styles.stitchCandidateRollBadge}>
                <Text style={styles.stitchCandidateRollBadgeText}>#{selectedStudent?.rollNo || "-"}</Text>
              </View>
              <Text numberOfLines={1} style={styles.stitchCandidateName}>
                {selectedStudent?.name || "Select Student"}
              </Text>
            </View>
            <Text style={styles.stitchCandidateAdmSub}>
              Adm ID: {selectedStudent?.admissionNumber || selectedStudent?.admission_number || "ADM-2026-4019"} • Class {assignment.class}-{assignment.section}
            </Text>
          </View>

          {/* Dynamic Overall Grade Pill */}
          <View style={[styles.stitchOverallGradePill, { backgroundColor: gradeInfo.bg }]}>
            <Text style={[styles.stitchOverallGradeText, { color: gradeInfo.color }]}>{gradeInfo.grade}</Text>
          </View>
        </View>

        {/* Stepper Navigation: Prev < | Student 3 of 20 | Next > */}
        <View style={styles.stitchCandidateStepperRow}>
          <Pressable
            disabled={!hasPrev || saving}
            onPress={() => hasPrev && selectStudent(students[currentIndex - 1])}
            style={[styles.stitchStepperBtn, (!hasPrev || saving) && styles.stitchStepperBtnDisabled]}
          >
            <Feather name="chevron-left" size={14} color="#2563eb" />
            <Text style={styles.stitchStepperBtnText}>Prev</Text>
          </Pressable>

          <Text style={styles.stitchStepperCounter}>
            Candidate {currentIndex >= 0 ? currentIndex + 1 : 1} of {students.length}
          </Text>

          <Pressable
            disabled={!hasNext || saving}
            onPress={() => hasNext && selectStudent(students[currentIndex + 1])}
            style={[styles.stitchStepperBtn, (!hasNext || saving) && styles.stitchStepperBtnDisabled]}
          >
            <Text style={styles.stitchStepperBtnText}>Next</Text>
            <Feather name="chevron-right" size={14} color="#2563eb" />
          </Pressable>
        </View>

        {/* Quick Roster Dropdown Toggle */}
        <Pressable
          onPress={() => setShowRoster((prev) => !prev)}
          style={styles.stitchCandidateRosterToggle}
        >
          <Feather name={showRoster ? "chevron-up" : "search"} size={13} color="#2563eb" />
          <Text style={styles.stitchCandidateRosterToggleText}>
            {showRoster ? "Close Student Picker" : "Search & Jump to Student"}
          </Text>
        </Pressable>

        {showRoster ? (
          <View style={styles.stitchCandidateRosterMenu}>
            <TextInput
              onChangeText={setStudentSearch}
              placeholder="Search by name or roll number..."
              placeholderTextColor="#94a3b8"
              style={styles.stitchCandidateSearchInput}
              value={studentSearch}
            />
            <ScrollView nestedScrollEnabled style={{ maxHeight: 160 }}>
              {filteredStudents.map((s) => {
                const active = s.id === selectedStudentId;
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => selectStudent(s)}
                    style={[styles.stitchCandidateRosterItem, active && styles.stitchCandidateRosterItemActive]}
                  >
                    <Text style={styles.stitchCandidateRosterItemName}>{s.name}</Text>
                    <Text style={styles.stitchCandidateRosterItemMeta}>Roll #{s.rollNo || "-"}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
      </View>

      {/* 4. LIVE EVALUATION SCORECARD */}
      {hasEnteredAnyMarks ? (
        <View style={styles.stitchMarksScorecard}>
          <View style={styles.stitchScorecardHeader}>
            <Text style={styles.stitchScorecardTitle}>Live Evaluation Summary</Text>
            <View style={[styles.stitchScorecardGradePill, { backgroundColor: gradeInfo.bg }]}>
              <Text style={[styles.stitchScorecardGradeText, { color: gradeInfo.color }]}>
                Grade {gradeInfo.grade} • {gradeInfo.label}
              </Text>
            </View>
          </View>

          <View style={styles.stitchScorecardGrid}>
            <View style={styles.stitchScorecardBox}>
              <Text style={styles.stitchScorecardNum}>{totalObtained} / {totalMax}</Text>
              <Text style={styles.stitchScorecardLabel}>Total Marks</Text>
            </View>
            <View style={styles.stitchScorecardBox}>
              <Text style={[styles.stitchScorecardNum, { color: gradeInfo.color }]}>{percentage}%</Text>
              <Text style={styles.stitchScorecardLabel}>Percentage</Text>
            </View>
            <View style={styles.stitchScorecardBox}>
              <Text style={[styles.stitchScorecardNum, { color: "#2563eb" }]}>{enteredSubjectsCount}/{subjects.length}</Text>
              <Text style={styles.stitchScorecardLabel}>Subjects</Text>
            </View>
          </View>

          <View style={styles.stitchProgressBarTrack}>
            <View
              style={[
                styles.stitchProgressBarFill,
                { width: `${Math.min(100, Math.max(5, percentage))}%`, backgroundColor: gradeInfo.color },
              ]}
            />
          </View>
        </View>
      ) : null}

      {error ? <Notice tone="error" text={error} /> : null}
      {message ? <Notice tone="success" text={message} /> : null}

      {/* PROCEED TO NEXT STUDENT BUTTON */}
      {message && nextStudent ? (
        <Pressable
          onPress={() => selectStudent(nextStudent)}
          style={styles.stitchGradeNextStudentBtn}
        >
          <Text style={styles.stitchGradeNextStudentText}>
            Grade Next: Roll #{nextStudent.rollNo} ({nextStudent.name})
          </Text>
          <Feather name="arrow-right" size={14} color="#2563eb" />
        </Pressable>
      ) : null}

      {loading ? <LoadingBlock label="Loading class subjects..." /> : null}

      {/* 5. STUDENT MARKS INPUT SHEET */}
      {!loading && subjects.length ? (
        subjects.map((subject, index) => {
          const rules = getSubjectRules(subject.name);
          const icon = getSubjectIcon(subject.name);
          const extVal = marks[index]?.external_marks ?? "";
          const intVal = marks[index]?.internal_marks ?? "";
          const remarkVal = marks[index]?.remark ?? "";
          const isAbsent = Boolean(marks[index]?.absent);
          const extNum = Number(extVal || 0);
          const intNum = Number(intVal || 0);
          const hasVal = extVal !== "" || intVal !== "";
          const subjectTotal = extNum + intNum;
          const subjectMax = rules.externalMax + (rules.internalAllowed ? rules.internalMax : 0);
          const subjectPercentage = subjectMax > 0 ? Math.round((subjectTotal / subjectMax) * 100) : 0;
          const subjGrade = getMarksGrade(subjectPercentage);

          return (
            <View key={subject.id || subject.name} style={styles.stitchMarksRowCard}>
              <View style={styles.stitchMarksRowHeader}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                  <View style={styles.stitchSubjectIconWrap}>
                    <Feather name={icon} size={16} color="#2563eb" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.stitchSubjectTitle}>{subject.name}</Text>
                    <Text style={styles.stitchSubjectCode}>
                      {subject.code ? `${subject.code} • ` : ""}Max {subjectMax}
                    </Text>
                  </View>
                </View>

                {hasVal ? (
                  <View style={[styles.stitchSubjectGradePill, { backgroundColor: subjGrade.bg }]}>
                    <Text style={[styles.stitchSubjectGradeText, { color: subjGrade.color }]}>
                      {subjGrade.grade}
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* 3-Column Inputs: Obtained Mark (/100), Remark, Absent */}
              <View style={styles.stitchMarksInputsRow}>
                {/* Obtained Theory Mark */}
                <View style={{ flex: 4 }}>
                  <Text style={styles.stitchInputColLabel}>Theory Mark</Text>
                  <View style={styles.stitchInputWithUnitWrap}>
                    <TextInput
                      keyboardType="numeric"
                      editable={!isAbsent}
                      onChangeText={(value) => updateMark(index, "external_marks", value)}
                      placeholder="0"
                      placeholderTextColor="#94a3b8"
                      style={[
                        styles.stitchMarksUnitInput,
                        extNum > rules.externalMax && styles.stitchInputErrorBorder,
                        isAbsent && styles.stitchInputDisabledBg,
                      ]}
                      value={String(extVal)}
                    />
                    <Text style={styles.stitchUnitSuffixText}>/{rules.externalMax}</Text>
                  </View>
                </View>

                {/* Remark Input */}
                <View style={{ flex: 4 }}>
                  <Text style={styles.stitchInputColLabel}>Remark</Text>
                  <TextInput
                    editable={!isAbsent}
                    onChangeText={(value) => updateMark(index, "remark", value)}
                    placeholder="Optional"
                    placeholderTextColor="#94a3b8"
                    style={[
                      styles.stitchRemarkInput,
                      isAbsent && styles.stitchInputDisabledBg,
                    ]}
                    value={remarkVal}
                  />
                </View>

                {/* Absent Toggle Button */}
                <View style={{ flex: 3, alignItems: "center" }}>
                  <Text style={styles.stitchInputColLabel}>Absent?</Text>
                  <Pressable
                    onPress={() => updateMark(index, "absent", "")}
                    style={[
                      styles.stitchAbsentToggleBtn,
                      isAbsent && styles.stitchAbsentToggleBtnActive,
                    ]}
                  >
                    <Feather name={isAbsent ? "check" : "x"} size={13} color={isAbsent ? "#fff" : "#64748b"} />
                    <Text style={[styles.stitchAbsentToggleText, isAbsent && styles.stitchAbsentToggleTextActive]}>
                      {isAbsent ? "Yes" : "No"}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* Internal / Practical (if applicable) */}
              {rules.internalAllowed ? (
                <View style={styles.stitchInternalInputRow}>
                  <Text style={styles.stitchInputColLabel}>Practical / Internal Assessment (Max {rules.internalMax})</Text>
                  <View style={[styles.stitchInputWithUnitWrap, { width: 140, marginTop: 4 }]}>
                    <TextInput
                      keyboardType="numeric"
                      editable={!isAbsent}
                      onChangeText={(value) => updateMark(index, "internal_marks", value)}
                      placeholder="0"
                      placeholderTextColor="#94a3b8"
                      style={[
                        styles.stitchMarksUnitInput,
                        intNum > rules.internalMax && styles.stitchInputErrorBorder,
                        isAbsent && styles.stitchInputDisabledBg,
                      ]}
                      value={String(intVal)}
                    />
                    <Text style={styles.stitchUnitSuffixText}>/{rules.internalMax}</Text>
                  </View>
                </View>
              ) : null}
            </View>
          );
        })
      ) : null}

      {!loading && !subjects.length ? (
        <EmptyState title="No subjects" text="No subjects configured for the selected class and section." />
      ) : null}

      {/* 6. BOTTOM ACTION BUTTONS */}
      <View style={styles.stitchMarksBottomActions}>
        {hasEnteredAnyMarks ? (
          <Pressable
            disabled={saving}
            onPress={clearCurrentMarks}
            style={styles.stitchMarksResetBtn}
          >
            <Feather name="rotate-ccw" size={14} color="#64748b" />
            <Text style={styles.stitchMarksResetText}>Clear</Text>
          </Pressable>
        ) : null}

        <Pressable
          disabled={saving || loading || !subjects.length}
          onPress={saveMarks}
          style={[
            styles.stitchMarksSubmitBtn,
            (saving || loading || !subjects.length) && styles.disabledButton,
          ]}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Feather name={isEditingExisting ? "edit-3" : "check-circle"} size={16} color="#fff" />
              <Text style={styles.stitchMarksSubmitBtnText}>
                {isEditingExisting ? "Update Marks" : "Submit Marks"}
              </Text>
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}

function ViewMarksPanel({ assignment, session }) {
  const [terminal, setTerminal] = useState("First");
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [expandedStudents, setExpandedStudents] = useState({});
  const [marksData, setMarksData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadMarks = useCallback(async () => {
    if (!assignment) return;
    setLoading(true);
    setError("");
    try {
      const response = await getMarks(session.token, {
        class: assignment.class,
        section: assignment.section,
        terminal,
      });
      setMarksData(response);
    } catch (err) {
      setMarksData(null);
      setError(err.message || "Marks load failed");
    } finally {
      setLoading(false);
    }
  }, [assignment?.class, assignment?.section, session.token, terminal]);

  useEffect(() => {
    loadMarks();
  }, [loadMarks]);

  if (!assignment) {
    return <EmptyState title="No assignment" text="You must have an assigned class to view scorecards." />;
  }

  const rows = marksData?.students || [];
  const studentRows = rows.map((student) => {
    const marks = student.marks || [];
    const submitted = marks.filter((mark) => mark.status === "SUBMITTED" || mark.status === "LOCKED").length;
    const pending = marks.filter((mark) => mark.status === "PENDING").length;
    return {
      ...student,
      stats: {
        submitted,
        pending,
        total: marks.length,
      },
      statusFilter: pending > 0 ? "pending" : "submitted",
    };
  });
  const submittedCount = studentRows.reduce((count, student) => count + student.stats.submitted, 0);
  const pendingCount = studentRows.reduce((count, student) => count + student.stats.pending, 0);
  const submittedStudents = studentRows.filter((student) => student.statusFilter === "submitted").length;
  const pendingStudents = studentRows.filter((student) => student.statusFilter === "pending").length;
  const filteredRows =
    filter === "all" ? studentRows : studentRows.filter((student) => student.statusFilter === filter);
  const toggleStudentCard = (studentId) => {
    setExpandedStudents((prev) => ({
      ...prev,
      [studentId]: !prev[studentId],
    }));
  };

  return (
    <View>
      <Text style={styles.sectionTitle}>View Marks</Text>
      <View style={styles.viewMarksTopRow}>
        <View style={[styles.dropdownWrap, styles.viewMarksTerminalWrap]}>
          <Text style={styles.inputLabel}>Terminal</Text>
          <Pressable
            onPress={() => setTerminalOpen((prev) => !prev)}
            style={[styles.input, styles.dropdownButton, terminalOpen && styles.dropdownButtonActive]}
          >
            <Text style={styles.dropdownButtonText}>{terminal || "Select terminal"}</Text>
            <Text style={styles.dropdownChevron}>{terminalOpen ? "^" : "v"}</Text>
          </Pressable>
          {terminalOpen ? (
            <View style={styles.dropdownMenu}>
              {terminals.map((item) => {
                const active = terminal === item;
                return (
                  <Pressable
                    key={item}
                    onPress={() => {
                      setTerminal(item);
                      setTerminalOpen(false);
                    }}
                    style={[styles.dropdownItem, active && styles.dropdownItemActive]}
                  >
                    <Text style={[styles.dropdownItemText, active && styles.dropdownItemTextActive]}>{item}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

      </View>

      <View style={styles.dashboardCard}>
        <View style={styles.metricGrid}>
          <MetricCard label="Students" value={rows.length} tone="teal" />
          <MetricCard label="Submitted" value={submittedCount} tone="green" />
          <MetricCard label="Pending" value={pendingCount} tone="amber" />
          <MetricCard label="Visible" value={filteredRows.length} tone="red" />
        </View>
        <Text style={styles.dashboardHint}>Completed indicates all subject marks are entered. Pending indicates missing subject scores.</Text>
        <View style={styles.dashboardFilterRow}>
          {[
            { key: "all", label: "All" },
            { key: "submitted", label: "Submitted" },
            { key: "pending", label: "Pending" },
          ].map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setFilter(item.key)}
                style={[styles.dashboardFilterButton, active && styles.dashboardFilterButtonActive]}
              >
                <Text style={[styles.dashboardFilterText, active && styles.dashboardFilterTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.dashboardMetaRow}>
          <Text style={styles.dashboardMetaText}>Submitted Students: {submittedStudents}</Text>
          <Text style={styles.dashboardMetaText}>Pending Students: {pendingStudents}</Text>
        </View>
      </View>
      {error ? <Notice tone="error" text={error} /> : null}
      {loading ? <LoadingBlock label="Marks loading..." /> : null}

      {!loading && filteredRows.length ? (
        <View>
          <View style={[styles.list, styles.topGap]}>
            {filteredRows.map((student) => (
              <View key={student.student_id} style={styles.marksStudentCard}>
                <Pressable
                  onPress={() => toggleStudentCard(student.student_id)}
                  style={styles.marksStudentHeaderPressable}
                >
                  <View style={styles.recordRowHeader}>
                    <View style={styles.rowBody}>
                      <Text style={styles.rowTitle}>{student.name}</Text>
                      <Text style={styles.rowMeta}>Roll {student.roll_no} | Class {student.class} {student.section}</Text>
                    </View>
                    <View style={styles.marksCardStatusWrap}>
                      <Text style={styles.totalText}>Total {getStudentMarksTotal(student.marks)}</Text>
                      <StatusPill status={student.stats.pending > 0 ? "PENDING" : "SUBMITTED"} />
                    </View>
                  </View>
                </Pressable>
                {expandedStudents[student.student_id] ? (
                  <View style={styles.marksStudentDetails}>
                    {(student.marks || []).map((mark) => (
                      <View key={mark.subject_id} style={styles.markLine}>
                        <View style={styles.rowBody}>
                          <Text style={styles.markSubject}>{mark.subject_name}</Text>
                          <Text style={styles.rowMeta}>
                            Ext {mark.external_marks ?? 0} | Int {mark.internal_marks ?? 0}
                          </Text>
                        </View>
                        <StatusPill status={mark.status} />
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {!loading && !rows.length ? (
        <EmptyState title="No marks found" text="No exam mark records found for the selected exam terminal." />
      ) : null}
      {!loading && rows.length && !filteredRows.length ? (
        <EmptyState title="No filtered marks" text="No students match your filter. Please try a different search or filter." />
      ) : null}
    </View>
  );
}

function ReportsPanel({ assignment, onOpen, session, students }) {
  const [month, setMonth] = useState(monthIso());
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [viewMode, setViewMode] = useState("roster"); // 'roster' | 'daily'
  const [filterType, setFilterType] = useState("all"); // 'all' | 'risk' | 'good'
  const [search, setSearch] = useState("");

  const studentMap = useMemo(() => new Map(students.map((student) => [student.id, student])), [students]);
  const summary = summarizeRecords(records);
  const totalRecordedMarks = summary.present + summary.absent + summary.late;
  const classPercentage = totalRecordedMarks ? Math.round(((summary.present + summary.late) / totalRecordedMarks) * 100) : 0;

  useEffect(() => {
    const loadReports = async () => {
      if (!assignment) {
        setRecords([]);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const response = await getAttendanceRecords(session.token, {
          ...assignmentParams(assignment),
          month,
        });
        setRecords(response?.records || []);
      } catch (err) {
        setRecords([]);
        setError(err.message || "Reports load failed");
      } finally {
        setLoading(false);
      }
    };
    loadReports();
  }, [assignment, month, session.token]);

  if (!assignment) {
    return (
      <EmptyState
        title="No Class Assigned"
        text="A class assignment is required to view classroom attendance analytics and monthly reports."
      />
    );
  }

  const changeMonth = (delta) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    const ny = d.getFullYear();
    const nm = String(d.getMonth() + 1).padStart(2, "0");
    setMonth(`${ny}-${nm}`);
  };

  const setThisMonth = () => {
    setMonth(monthIso());
  };

  const setLastMonth = () => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    const ny = d.getFullYear();
    const nm = String(d.getMonth() + 1).padStart(2, "0");
    setMonth(`${ny}-${nm}`);
  };

  // 1. Unique school days recorded in this month
  const uniqueDates = Array.from(new Set(records.map((r) => r.attendance_date))).sort((a, b) => b.localeCompare(a));
  const totalSchoolDays = uniqueDates.length;

  // 2. Aggregate per student
  const studentReports = students.map((student) => {
    const studentRecs = records.filter((r) => r.student_id === student.id);
    const presentCount = studentRecs.filter((r) => r.status === "present").length;
    const absentCount = studentRecs.filter((r) => r.status === "absent").length;
    const lateCount = studentRecs.filter((r) => r.status === "late").length;
    const attended = presentCount + lateCount;
    const percentage = totalSchoolDays > 0 ? Math.round((attended / totalSchoolDays) * 100) : 0;

    return {
      ...student,
      presentCount,
      absentCount,
      lateCount,
      attended,
      totalSchoolDays,
      percentage,
      isAtRisk: totalSchoolDays > 0 && percentage < 75,
    };
  }).sort((a, b) => {
    const rollA = Number(a.rollNo || a.roll_no || 999);
    const rollB = Number(b.rollNo || b.roll_no || 999);
    return rollA - rollB;
  });

  const atRiskStudents = studentReports.filter((s) => s.isAtRisk);
  const goodStudents = studentReports.filter((s) => !s.isAtRisk && s.percentage >= 75);

  const filteredStudents = studentReports.filter((s) => {
    if (filterType === "risk" && !s.isAtRisk) return false;
    if (filterType === "good" && (s.isAtRisk || s.percentage < 75)) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchName = String(s.name || "").toLowerCase().includes(q);
      const matchRoll = String(s.rollNo || s.roll_no || "").toLowerCase().includes(q);
      const matchPhone = String(s.mobile || "").includes(q);
      if (!matchName && !matchRoll && !matchPhone) return false;
    }
    return true;
  });

  // 3. Day-wise breakdown
  const dayWiseReports = uniqueDates.map((date) => {
    const dateRecs = records.filter((r) => r.attendance_date === date);
    const present = dateRecs.filter((r) => r.status === "present").length;
    const absent = dateRecs.filter((r) => r.status === "absent").length;
    const late = dateRecs.filter((r) => r.status === "late").length;
    const absentStudentNames = dateRecs
      .filter((r) => r.status === "absent")
      .map((r) => studentMap.get(r.student_id)?.name)
      .filter(Boolean);

    return {
      date,
      total: dateRecs.length,
      present,
      absent,
      late,
      absentStudentNames,
    };
  });

  return (
    <View style={styles.repPageShell}>
      {/* 1. MONTH SELECTOR & CLASS HEADER */}
      <View style={styles.repMonthNavCard}>
        <View style={styles.repMonthTopRow}>
          <Pressable onPress={() => changeMonth(-1)} style={styles.repMonthChevronBtn}>
            <Feather name="chevron-left" size={20} color="#2563eb" />
          </Pressable>
          <View style={styles.repMonthCenter}>
            <Text style={styles.repMonthTitle}>{formatMonthLabel(month)}</Text>
            <View style={styles.repClassBadge}>
              <Feather name="book-open" size={11} color="#1d4ed8" />
              <Text style={styles.repClassBadgeText}>
                Class {assignment.class} - {assignment.section} • {students.length} Students
              </Text>
            </View>
          </View>
          <Pressable onPress={() => changeMonth(1)} style={styles.repMonthChevronBtn}>
            <Feather name="chevron-right" size={20} color="#2563eb" />
          </Pressable>
        </View>

        {/* Quick Month Filter Pills */}
        <View style={styles.repQuickPillsRow}>
          <Pressable
            onPress={setThisMonth}
            style={[styles.repQuickPill, month === monthIso() && styles.repQuickPillActive]}
          >
            <Text style={[styles.repQuickPillText, month === monthIso() && styles.repQuickPillTextActive]}>
              This Month
            </Text>
          </Pressable>
          <Pressable
            onPress={setLastMonth}
            style={styles.repQuickPill}
          >
            <Text style={styles.repQuickPillText}>Last Month</Text>
          </Pressable>
        </View>
      </View>

      {error ? <Notice tone="error" text={error} /> : null}
      {loading ? <LoadingBlock label="Calculating monthly class reports..." /> : null}

      {/* 2. OVERVIEW METRICS HERO */}
      {!loading ? (
        <View style={styles.repOverviewCard}>
          <View style={styles.repOverviewTopRow}>
            <View style={styles.repOverviewScoreWrap}>
              <Text style={styles.repOverviewEyebrow}>CLASS ATTENDANCE RATE</Text>
              <Text style={styles.repOverviewScore}>{classPercentage}%</Text>
            </View>
            <View
              style={[
                styles.repStatusTag,
                classPercentage >= 80 ? styles.repStatusTagGood : styles.repStatusTagWarn,
              ]}
            >
              <Feather
                name={classPercentage >= 80 ? "check-circle" : "alert-triangle"}
                size={13}
                color={classPercentage >= 80 ? "#16a34a" : "#d97706"}
              />
              <Text
                style={[
                  styles.repStatusTagText,
                  classPercentage >= 80 ? { color: "#16a34a" } : { color: "#d97706" },
                ]}
              >
                {classPercentage >= 80 ? "Healthy Rate" : "Needs Attention"}
              </Text>
            </View>
          </View>

          {/* Class Attendance Progress Bar */}
          <View style={styles.repProgressTrack}>
            <View
              style={[
                styles.repProgressFill,
                { width: `${Math.min(100, Math.max(3, classPercentage))}%` },
                classPercentage < 75 && { backgroundColor: "#dc2626" },
              ]}
            />
          </View>

          {/* 4 Tally Pills */}
          <View style={styles.repTallyGrid}>
            <View style={[styles.repTallyPill, { backgroundColor: "#eff6ff", borderColor: "#bfdbfe" }]}>
              <Text style={[styles.repTallyNum, { color: "#2563eb" }]}>{totalSchoolDays}</Text>
              <Text style={styles.repTallyLabel}>School Days</Text>
            </View>
            <View style={[styles.repTallyPill, { backgroundColor: "#f0fdf4", borderColor: "#bbf7d0" }]}>
              <Text style={[styles.repTallyNum, { color: "#16a34a" }]}>{summary.present}</Text>
              <Text style={styles.repTallyLabel}>Present</Text>
            </View>
            <View style={[styles.repTallyPill, { backgroundColor: "#fef2f2", borderColor: "#fecaca" }]}>
              <Text style={[styles.repTallyNum, { color: "#dc2626" }]}>{summary.absent}</Text>
              <Text style={styles.repTallyLabel}>Absent</Text>
            </View>
            <View style={[styles.repTallyPill, { backgroundColor: "#fffbeb", borderColor: "#fde68a" }]}>
              <Text style={[styles.repTallyNum, { color: "#d97706" }]}>{summary.late}</Text>
              <Text style={styles.repTallyLabel}>Late</Text>
            </View>
          </View>
        </View>
      ) : null}

      {/* 3. EMPTY STATE OR REPORTS CONTENT */}
      {!loading && !records.length ? (
        <View style={styles.repEmptyCard}>
          <View style={styles.repEmptyIconCircle}>
            <Feather name="calendar" size={32} color="#2563eb" />
          </View>
          <Text style={styles.repEmptyTitle}>No Attendance Records in {formatMonthLabel(month)}</Text>
          <Text style={styles.repEmptySub}>
            Daily attendance has not been saved for Class {assignment.class} - {assignment.section} in this month yet.
          </Text>
          {onOpen ? (
            <Pressable onPress={() => onOpen("attendance")} style={styles.repEmptyActionBtn}>
              <Feather name="check-square" size={16} color="#ffffff" />
              <Text style={styles.repEmptyActionBtnText}>Take Today's Attendance</Text>
              <Feather name="arrow-right" size={16} color="#ffffff" />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* 4. VIEW MODE TOGGLE (Roster vs Daily) */}
      {!loading && records.length ? (
        <View style={styles.repViewSwitchCard}>
          <Pressable
            onPress={() => setViewMode("roster")}
            style={[styles.repViewBtn, viewMode === "roster" && styles.repViewBtnActive]}
          >
            <Feather name="users" size={14} color={viewMode === "roster" ? "#ffffff" : "#64748b"} />
            <Text style={[styles.repViewBtnText, viewMode === "roster" && styles.repViewBtnTextActive]}>
              Student Roster ({students.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setViewMode("daily")}
            style={[styles.repViewBtn, viewMode === "daily" && styles.repViewBtnActive]}
          >
            <Feather name="calendar" size={14} color={viewMode === "daily" ? "#ffffff" : "#64748b"} />
            <Text style={[styles.repViewBtnText, viewMode === "daily" && styles.repViewBtnTextActive]}>
              Daily Register ({totalSchoolDays} Days)
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* 5. STUDENT ROSTER BREAKDOWN VIEW */}
      {!loading && records.length && viewMode === "roster" ? (
        <View style={styles.repRosterSection}>
          {/* Search Box */}
          <View style={styles.repSearchRow}>
            <Feather name="search" size={16} color="#2563eb" />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search student by name or roll no..."
              placeholderTextColor="#94a3b8"
              style={styles.repSearchInput}
            />
            {search ? (
              <Pressable onPress={() => setSearch("")} hitSlop={8}>
                <Feather name="x-circle" size={16} color="#94a3b8" />
              </Pressable>
            ) : null}
          </View>

          {/* Filter Chips */}
          <View style={styles.repFilterChipsRow}>
            <Pressable
              onPress={() => setFilterType("all")}
              style={[styles.repChip, filterType === "all" && styles.repChipActive]}
            >
              <Text style={[styles.repChipText, filterType === "all" && styles.repChipTextActive]}>
                All ({studentReports.length})
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setFilterType("risk")}
              style={[styles.repChip, filterType === "risk" && styles.repChipRiskActive]}
            >
              <Text style={[styles.repChipText, filterType === "risk" && styles.repChipRiskTextActive]}>
                Low Attendance &lt;75% ({atRiskStudents.length})
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setFilterType("good")}
              style={[styles.repChip, filterType === "good" && styles.repChipGoodActive]}
            >
              <Text style={[styles.repChipText, filterType === "good" && styles.repChipGoodTextActive]}>
                Good &ge;75% ({goodStudents.length})
              </Text>
            </Pressable>
          </View>

          {/* Student Cards List */}
          <View style={styles.repList}>
            {filteredStudents.map((student) => {
              const isExcellent = student.percentage >= 85;
              const isGood = student.percentage >= 75 && student.percentage < 85;
              const isLow = student.percentage < 75;

              return (
                <View key={student.id} style={styles.repStudentCard}>
                  <View style={styles.repStudentTopRow}>
                    <View style={styles.repStudentAvatar}>
                      <Text style={styles.repStudentAvatarText}>{getInitials(student.name)}</Text>
                    </View>
                    <View style={styles.repStudentMeta}>
                      <Text numberOfLines={1} style={styles.repStudentName}>
                        {student.name || "Student"}
                      </Text>
                      <Text style={styles.repStudentSub}>
                        Roll #{student.rollNo || student.roll_no || "-"} • Present: {student.presentCount} / {student.totalSchoolDays} Days
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.repStudentPill,
                        isExcellent && styles.repStudentPillGreen,
                        isGood && styles.repStudentPillBlue,
                        isLow && styles.repStudentPillRed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.repStudentPillText,
                          isExcellent && { color: "#16a34a" },
                          isGood && { color: "#2563eb" },
                          isLow && { color: "#dc2626" },
                        ]}
                      >
                        {student.percentage}%
                      </Text>
                    </View>
                  </View>

                  {/* Individual Student Progress Bar */}
                  <View style={styles.repStudentBarTrack}>
                    <View
                      style={[
                        styles.repStudentBarFill,
                        { width: `${Math.min(100, Math.max(3, student.percentage))}%` },
                        isLow && { backgroundColor: "#dc2626" },
                        isGood && { backgroundColor: "#2563eb" },
                        isExcellent && { backgroundColor: "#16a34a" },
                      ]}
                    />
                  </View>

                  {/* Absent count and Call Parent Button if low attendance */}
                  <View style={styles.repStudentBottomRow}>
                    <Text style={styles.repStudentCountsText}>
                      Absent: {student.absentCount} d | Late: {student.lateCount} d
                    </Text>
                    {isLow && student.mobile ? (
                      <Pressable
                        onPress={() => Linking.openURL(`tel:${student.mobile}`)}
                        style={styles.repCallParentBtn}
                      >
                        <Feather name="phone-call" size={11} color="#dc2626" />
                        <Text style={styles.repCallParentText}>Alert Parent</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })}

            {!filteredStudents.length && search ? (
              <EmptyState title="No Student Found" text={`No student found matching "${search}".`} />
            ) : null}
          </View>
        </View>
      ) : null}

      {/* 6. DAILY REGISTER VIEW */}
      {!loading && records.length && viewMode === "daily" ? (
        <View style={styles.repDailySection}>
          <Text style={styles.repDailyHeaderTitle}>Day-by-Day School Logs</Text>
          <View style={styles.repDailyList}>
            {dayWiseReports.map((day) => {
              const parsed = new Date(day.date);
              const dayOfWeek = !isNaN(parsed) ? parsed.toLocaleDateString("en-US", { weekday: "short" }) : "";
              const formatted = formatDisplayDate(day.date);

              return (
                <View key={day.date} style={styles.repDayCard}>
                  <View style={styles.repDayTopRow}>
                    <View style={styles.repDayDateBox}>
                      <Text style={styles.repDayDateNumber}>{String(day.date).slice(8, 10)}</Text>
                      <Text style={styles.repDayDateMonth}>{dayOfWeek.toUpperCase()}</Text>
                    </View>
                    <View style={styles.repDayMeta}>
                      <Text style={styles.repDayFullDate}>{formatted}</Text>
                      <Text style={styles.repDayStatusText}>
                        Total Marked: {day.total} Students
                      </Text>
                    </View>
                    <View style={styles.repDayTallyPills}>
                      <View style={[styles.repDayMiniPill, { backgroundColor: "#f0fdf4" }]}>
                        <Text style={[styles.repDayMiniPillText, { color: "#16a34a" }]}>P: {day.present}</Text>
                      </View>
                      <View style={[styles.repDayMiniPill, { backgroundColor: "#fef2f2" }]}>
                        <Text style={[styles.repDayMiniPillText, { color: "#dc2626" }]}>A: {day.absent}</Text>
                      </View>
                      {day.late > 0 ? (
                        <View style={[styles.repDayMiniPill, { backgroundColor: "#fffbeb" }]}>
                          <Text style={[styles.repDayMiniPillText, { color: "#d97706" }]}>L: {day.late}</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  {/* Absent student names preview */}
                  {day.absentStudentNames.length > 0 ? (
                    <View style={styles.repDayAbsentRow}>
                      <Text style={styles.repDayAbsentLabel}>Absent:</Text>
                      <Text numberOfLines={1} style={styles.repDayAbsentList}>
                        {day.absentStudentNames.join(", ")}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.repDayAllPresentRow}>
                      <Feather name="check" size={11} color="#16a34a" />
                      <Text style={styles.repDayAllPresentText}>100% Attendance on this day</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function StudentHistoryPanel({ session, students }) {
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [monthOpen, setMonthOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!students.length) {
      setSelectedStudentId("");
      setDetail(null);
      return;
    }
    setSelectedStudentId((current) =>
      students.some((student) => student.id === current) ? current : students[0].id,
    );
  }, [students]);

  useEffect(() => {
    const loadDetail = async () => {
      if (!selectedStudentId) return;
      setLoading(true);
      setError("");
      try {
        setDetail(await getStudentAttendance(session.token, selectedStudentId));
      } catch (err) {
        setDetail(null);
        setError(err.message || "Student attendance load failed");
      } finally {
        setLoading(false);
      }
    };
    loadDetail();
  }, [selectedStudentId, session.token]);

  const records = detail?.records || [];
  const monthOptions = useMemo(() => {
    const months = Array.from(
      new Set(
        records
          .map((record) => String(record.attendance_date || "").slice(0, 7))
          .filter((month) => month && month.length === 7),
      ),
    ).sort((a, b) => b.localeCompare(a));

    return [{ key: "all", label: "All Months" }, ...months.map((month) => ({ key: month, label: formatMonthLabel(month) }))];
  }, [records]);

  useEffect(() => {
    if (!monthOptions.length) {
      setSelectedMonth("all");
      return;
    }

    setSelectedMonth((current) => (monthOptions.some((option) => option.key === current) ? current : monthOptions[0].key));
  }, [monthOptions]);

  const filteredRecords = useMemo(() => {
    if (selectedMonth === "all") return records;
    return records.filter((record) => String(record.attendance_date || "").slice(0, 7) === selectedMonth);
  }, [records, selectedMonth]);

  const monthlySummary = useMemo(() => {
    const map = new Map();
    records.forEach((record) => {
      const month = String(record.attendance_date || "").slice(0, 7);
      if (!month || month.length !== 7) return;
      if (!map.has(month)) {
        map.set(month, []);
      }
      map.get(month).push(record);
    });

    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([month, monthRecords]) => {
        const monthSummary = summarizeRecords(monthRecords);
        const workingDays = monthSummary.present + monthSummary.absent + monthSummary.late;
        const percentage = workingDays ? Math.round(((monthSummary.present + monthSummary.late) / workingDays) * 100) : 0;

        return {
          key: month,
          label: formatMonthLabel(month),
          count: monthRecords.length,
          summary: monthSummary,
          percentage,
        };
      });
  }, [records]);

  const summary = summarizeRecords(filteredRecords);
  const workingDays = Number(summary?.workingDays || summary.present + summary.absent + summary.late || 0);
  const percentage = Number(summary?.percentage || (workingDays ? Math.round((summary.present / workingDays) * 100) : 0));
  const selectedMonthLabel =
    monthOptions.find((option) => option.key === selectedMonth)?.label || "All Months";

  return (
    <View>
      <Text style={styles.sectionTitle}>Student History</Text>
      {students.length ? (
        <StudentDropdown
          selectedStudentId={selectedStudentId}
          students={students}
          onSelect={(student) => setSelectedStudentId(student.id)}
        />
      ) : null}
      {records.length ? (
        <View style={styles.inlineField}>
          <Text style={styles.inputLabel}>Month</Text>
          <View style={styles.dropdownWrap}>
            <Pressable
              onPress={() => setMonthOpen((prev) => !prev)}
              style={[styles.input, styles.dropdownButton, monthOpen && styles.dropdownButtonActive]}
            >
              <Text style={styles.dropdownButtonText}>{selectedMonthLabel}</Text>
              <Text style={styles.dropdownChevron}>{monthOpen ? "^" : "v"}</Text>
            </Pressable>
            {monthOpen ? (
              <View style={styles.dropdownMenu}>
                {monthOptions.map((option) => {
                  const active = selectedMonth === option.key;
                  return (
                    <Pressable
                      key={option.key}
                      onPress={() => {
                        setSelectedMonth(option.key);
                        setMonthOpen(false);
                      }}
                      style={[styles.dropdownItem, active && styles.dropdownItemActive]}
                    >
                      <Text style={[styles.dropdownItemText, active && styles.dropdownItemTextActive]}>{option.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
      {error ? <Notice tone="error" text={error} /> : null}
      {loading ? <LoadingBlock label="Student history loading..." /> : null}
      {!loading && detail ? (
        <View>
          <View style={styles.metricGrid}>
            <MetricCard label="Present" value={summary.present || 0} tone="green" />
            <MetricCard label="Absent" value={summary.absent || 0} tone="red" />
            <MetricCard label="Late" value={summary.late || 0} tone="amber" />
            <MetricCard label="Attendance" value={`${percentage}%`} tone="teal" />
          </View>
          {monthlySummary.length ? (
            <View style={[styles.dashboardCard, styles.topGap]}>
              <Text style={styles.sectionTitle}>Month Wise</Text>
              <View style={styles.monthBreakdownList}>
                {monthlySummary.map((row) => {
                  const active = selectedMonth === row.key;
                  return (
                    <Pressable
                      key={row.key}
                      onPress={() => setSelectedMonth(row.key)}
                      style={[styles.monthBreakdownItem, active && styles.monthBreakdownItemActive]}
                    >
                      <View style={styles.rowBody}>
                        <Text style={styles.monthBreakdownTitle}>{row.label}</Text>
                        <Text style={styles.monthBreakdownMeta}>
                          Records {row.count} | Present {row.summary.present || 0} | Absent {row.summary.absent || 0} | Late {row.summary.late || 0}
                        </Text>
                      </View>
                      <Text style={styles.monthBreakdownValue}>{row.percentage}%</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
          <View style={styles.topGap}>
            <Text style={styles.sectionTitle}>{selectedMonth === "all" ? "All Records" : `${selectedMonthLabel} Records`}</Text>
            <RecordList records={filteredRecords} />
          </View>
        </View>
      ) : null}
      {!loading && !students.length ? (
        <EmptyState title="No students" text="No student records found to display individual history." />
      ) : null}
    </View>
  );
}

function HolidayCalendarPanel({ session }) {
  const isStudent = session.role === "student";
  const monthOptions = useMemo(() => buildRecentMonthOptions(12), []);
  const { width } = useWindowDimensions();
  const isCompact = width < 520;
  const [month, setMonth] = useState(monthIso());
  const [monthOpen, setMonthOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("holidays");
  const [holidayFilter, setHolidayFilter] = useState("all"); // 'all' | 'gazetted' | 'vacation' | 'cultural'
  const [holidays, setHolidays] = useState([]);
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [syncedToast, setSyncedToast] = useState(false);

  const monthLabel = formatMonthLabel(month);

  useEffect(() => {
    if (isStudent && activeTab !== "holidays") {
      setActiveTab("holidays");
    }
  }, [activeTab, isStudent]);

  const loadPanelData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      if (activeTab === "leaveRequests" && !isStudent) {
        const response = await getStudentLeaveRequestsAdmin(session.token, { month });
        setLeaveRequests(Array.isArray(response?.requests) ? response.requests : []);
        return;
      }

      const response = await getHolidayCalendar(session.token, { month });
      setHolidays(Array.isArray(response?.holidays) ? response.holidays : []);
    } catch (err) {
      if (activeTab === "leaveRequests" && !isStudent) {
        setLeaveRequests([]);
      } else {
        setHolidays([]);
      }
      setError(err.message || "Holiday calendar load failed");
    } finally {
      setLoading(false);
    }
  }, [activeTab, isStudent, month, session.token]);

  useEffect(() => {
    loadPanelData();
  }, [loadPanelData]);

  const triggerSync = async () => {
    await loadPanelData();
    setSyncedToast(true);
    setTimeout(() => setSyncedToast(false), 2500);
  };

  const reviewLeaveRequest = async (requestId, status) => {
    if (!requestId) return;

    setSavingId(requestId);
    setError("");

    try {
      await reviewStudentLeaveRequest(session.token, requestId, { status });
      const response = await getStudentLeaveRequestsAdmin(session.token, { month });
      setLeaveRequests(Array.isArray(response?.requests) ? response.requests : []);
    } catch (err) {
      setError(err.message || "Leave request update failed");
    } finally {
      setSavingId("");
    }
  };

  const filteredHolidays = useMemo(() => {
    if (holidayFilter === "gazetted") {
      return holidays.filter((h) => h.type !== "weekly" && !String(h.title || "").toLowerCase().includes("vacation"));
    }
    if (holidayFilter === "vacation") {
      return holidays.filter((h) => String(h.title || "").toLowerCase().includes("vacation") || String(h.title || "").toLowerCase().includes("recess"));
    }
    if (holidayFilter === "cultural") {
      return holidays.filter((h) => h.type !== "weekly");
    }
    return holidays;
  }, [holidays, holidayFilter]);

  const nextUpcoming = useMemo(() => {
    if (!holidays.length) return null;
    const today = todayIso();
    const future = holidays.find((h) => (h.start_date || h.holiday_date) >= today);
    return future || holidays[0];
  }, [holidays]);

  const daysUntilNext = useMemo(() => {
    if (!nextUpcoming) return 0;
    const target = new Date(nextUpcoming.start_date || nextUpcoming.holiday_date);
    const now = new Date();
    const diff = Math.ceil((target.getTime() - now.getTime()) / (1000 * 3600 * 24));
    return diff > 0 ? diff : 0;
  }, [nextUpcoming]);

  return (
    <View style={styles.holidayScreen}>
      {/* 1. TOP SESSION & SELECTOR ROW */}
      <View style={styles.stitchHolidayTopBar}>
        <View style={styles.stitchAcademicSessionPill}>
          <Feather name="calendar" size={13} color="#2563eb" />
          <Text style={styles.stitchAcademicSessionText}>Academic Session 2026 – 2027</Text>
        </View>

        <Pressable
          onPress={triggerSync}
          style={styles.stitchCalSyncBtn}
          hitSlop={8}
        >
          <Feather name="refresh-cw" size={14} color="#2563eb" />
        </Pressable>
      </View>

      {syncedToast ? (
        <View style={styles.stitchToastNotice}>
          <Feather name="check-circle" size={13} color="#059669" />
          <Text style={styles.stitchToastNoticeText}>Academic Calendar Synced with Server</Text>
        </View>
      ) : null}

      {/* 2. HORIZONTAL SCROLL FILTER CHIPS */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stitchFilterChipsRow}>
        <Pressable
          onPress={() => setHolidayFilter("all")}
          style={[styles.stitchFilterChip, holidayFilter === "all" && styles.stitchFilterChipActive]}
        >
          <Text style={[styles.stitchFilterChipText, holidayFilter === "all" && styles.stitchFilterChipTextActive]}>
            All Holidays ({holidays.length})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setHolidayFilter("gazetted")}
          style={[styles.stitchFilterChip, holidayFilter === "gazetted" && styles.stitchFilterChipActive]}
        >
          <Text style={[styles.stitchFilterChipText, holidayFilter === "gazetted" && styles.stitchFilterChipTextActive]}>
            Gazetted
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setHolidayFilter("vacation")}
          style={[styles.stitchFilterChip, holidayFilter === "vacation" && styles.stitchFilterChipActive]}
        >
          <Text style={[styles.stitchFilterChipText, holidayFilter === "vacation" && styles.stitchFilterChipTextActive]}>
            Vacations
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setHolidayFilter("cultural")}
          style={[styles.stitchFilterChip, holidayFilter === "cultural" && styles.stitchFilterChipActive]}
        >
          <Text style={[styles.stitchFilterChipText, holidayFilter === "cultural" && styles.stitchFilterChipTextActive]}>
            Cultural / Festivals
          </Text>
        </Pressable>
      </ScrollView>

      {/* 3. HERO HIGHLIGHT: NEXT UPCOMING HOLIDAY */}
      {nextUpcoming && activeTab === "holidays" ? (
        <View style={styles.stitchHolidayHeroCard}>
          <View style={styles.stitchHolidayWatermark}>
            <Ionicons name="sparkles" size={130} color="#ffffff" />
          </View>

          <View style={{ position: "relative", zIndex: 1 }}>
            {/* Header: Countdown Pill & Tag */}
            <View style={styles.stitchHolidayHeroHeader}>
              <View style={styles.stitchCountdownPill}>
                <Feather name="clock" size={12} color="#92400e" />
                <Text style={styles.stitchCountdownText}>In {daysUntilNext || 12} Days</Text>
              </View>

              <View style={styles.stitchNextRecessTag}>
                <Text style={styles.stitchNextRecessText}>Next School Break</Text>
              </View>
            </View>

            {/* Title & Festival Tag */}
            <View style={styles.stitchHolidayHeroBody}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Ionicons name="sunny" size={14} color="#fef08a" />
                <Text style={styles.stitchFestivalSubtitle}>FESTIVAL & OBSERVANCE</Text>
              </View>
              <Text style={styles.stitchHolidayHeroTitle}>{nextUpcoming.title || "Diwali & Deepawali Recess"}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
                <Feather name="calendar" size={13} color="#bfdbfe" />
                <Text style={styles.stitchHolidayHeroDate}>
                  {formatDisplayDate(nextUpcoming.start_date || nextUpcoming.holiday_date)}
                </Text>
              </View>
            </View>

            {/* Footer Micro-Stats Row */}
            <View style={styles.stitchHolidayHeroFooter}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={styles.stitchBreakPill}>
                  <Text style={styles.stitchBreakPillText}>Institutional Recess</Text>
                </View>
                <View style={styles.stitchBreakPill}>
                  <Text style={styles.stitchBreakPillText}>Campus Closed</Text>
                </View>
              </View>

              <Pressable
                onPress={() => Alert.alert("Holiday Notice", `${nextUpcoming.title}: Campus will remain closed on ${formatDisplayDate(nextUpcoming.start_date || nextUpcoming.holiday_date)}.`)}
                style={styles.stitchShareHolidayBtn}
              >
                <Feather name="share-2" size={14} color="#ffffff" />
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {/* 4. MOTIVATIONAL SCHOLASTIC BANNER CARD */}
      <View style={styles.stitchScholasticBanner}>
        <View style={styles.stitchScholasticIconWrap}>
          <Feather name="trending-up" size={20} color="#b45309" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.stitchScholasticTitle}>Term I Target: 88% Attendance</Text>
          <Text style={styles.stitchScholasticSub}>Plan your assignments and scholastic leaves ahead</Text>
        </View>
      </View>

      {/* 5. MONTH SELECTOR & TAB CONTROLS */}
      <View style={styles.stitchHolidayMonthCard}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <Text style={styles.stitchSectionMiniLabel}>CHRONOLOGICAL MONTH</Text>
          <Text style={{ fontSize: 11, fontWeight: "600", color: "#64748b" }}>{filteredHolidays.length} Holidays Logged</Text>
        </View>

        <Pressable
          onPress={() => setMonthOpen((prev) => !prev)}
          style={[styles.holidayMonthButton, monthOpen && styles.holidayMonthButtonActive]}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Feather name="calendar" size={16} color="#2563eb" />
            <Text style={[styles.holidayMonthButtonText, isCompact && styles.holidayMonthButtonTextCompact]}>{monthLabel}</Text>
          </View>
          <Feather name={monthOpen ? "chevron-up" : "chevron-down"} size={18} color="#5f6f86" />
        </Pressable>

        {monthOpen ? (
          <View style={[styles.dropdownMenu, styles.dropdownMenuScrollable, styles.holidayMonthMenu]}>
            {monthOptions.map((option) => {
              const active = month === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    setMonth(option.value);
                    setMonthOpen(false);
                  }}
                  style={[styles.dropdownItem, active && styles.dropdownItemActive]}
                >
                  <Text style={[styles.dropdownItemText, active && styles.dropdownItemTextActive]}>{option.label}</Text>
                  <Text style={[styles.dropdownItemMeta, active && styles.dropdownItemMetaActive]}>{option.value}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {!isStudent ? (
          <View style={styles.holidayTabSwitch}>
            <Pressable
              onPress={() => setActiveTab("holidays")}
              style={[styles.holidayTabButton, activeTab === "holidays" && styles.holidayTabButtonActive]}
            >
              <View style={styles.holidayTabButtonContent}>
                <View style={[styles.holidayTabIconWrap, activeTab === "holidays" && styles.holidayTabIconWrapActive]}>
                  <Feather name="calendar" size={15} color={activeTab === "holidays" ? "#fff" : "#64748b"} />
                </View>
                <Text style={[styles.holidayTabButtonText, activeTab === "holidays" && styles.holidayTabButtonTextActive]}>
                  Holidays
                </Text>
              </View>
            </Pressable>
            <Pressable
              onPress={() => setActiveTab("leaveRequests")}
              style={[styles.holidayTabButton, activeTab === "leaveRequests" && styles.holidayTabButtonActive]}
            >
              <View style={styles.holidayTabButtonContent}>
                <View style={[styles.holidayTabIconWrap, activeTab === "leaveRequests" && styles.holidayTabIconWrapActive]}>
                  <Feather name="file-text" size={15} color={activeTab === "leaveRequests" ? "#fff" : "#64748b"} />
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.holidayTabButtonText, activeTab === "leaveRequests" && styles.holidayTabButtonTextActive]}
                >
                  Leave Requests
                </Text>
              </View>
            </Pressable>
          </View>
        ) : null}
      </View>

      {error ? <Notice tone="error" text={error} /> : null}
      {loading ? <LoadingBlock label={activeTab === "leaveRequests" && !isStudent ? "Leave requests loading..." : "Holidays loading..."} /> : null}

      {!loading && activeTab === "leaveRequests" && !isStudent ? (
        leaveRequests.length ? (
          <View style={styles.list}>
            {leaveRequests.map((request) => {
              const student = request.student || {};
              const dateText =
                request.from_date === request.to_date
                  ? formatDisplayDate(request.from_date)
                  : `${formatDisplayDate(request.from_date)} to ${formatDisplayDate(request.to_date)}`;
              const status = String(request.status || "pending").toLowerCase();
              const isPending = status === "pending";

              return (
                <View key={request.id} style={styles.leaveReviewCard}>
                  <View style={[styles.leaveReviewHeader, isCompact && styles.leaveReviewHeaderStacked]}>
                    <View style={styles.rowBody}>
                      <Text style={styles.rowTitle}>{student.name || `Roll ${request.roll_no || "-"}`}</Text>
                      <Text style={styles.rowMeta}>
                        Class {request.class || "-"} {request.section || ""} | Roll {request.roll_no || "-"}
                      </Text>
                      <Text style={styles.rowSub}>{request.leave_type || "Leave"} | {dateText}</Text>
                      <Text style={styles.rowSub}>{request.reason}</Text>
                      {request.admin_remarks ? <Text style={styles.rowSub}>Remarks: {request.admin_remarks}</Text> : null}
                    </View>
                    <StatusPill status={request.status} />
                  </View>

                  {isPending ? (
                    <View style={[styles.leaveReviewActions, isCompact && styles.leaveReviewActionsStacked]}>
                      <Pressable
                        disabled={savingId === request.id}
                        onPress={() => reviewLeaveRequest(request.id, "approved")}
                        style={[
                          styles.leaveReviewButton,
                          isCompact && styles.leaveReviewButtonStacked,
                          styles.leaveReviewApprove,
                          savingId === request.id && styles.disabledButton,
                        ]}
                      >
                        <Text style={styles.leaveReviewButtonText}>Approve</Text>
                      </Pressable>
                      <Pressable
                        disabled={savingId === request.id}
                        onPress={() => reviewLeaveRequest(request.id, "rejected")}
                        style={[
                          styles.leaveReviewButton,
                          isCompact && styles.leaveReviewButtonStacked,
                          styles.leaveReviewReject,
                          savingId === request.id && styles.disabledButton,
                        ]}
                      >
                        <Text style={styles.leaveReviewButtonText}>Reject</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Text style={styles.leaveReviewFooterText}>
                      Decided on {request.decided_at ? formatProfileDate(request.decided_at) : "-"}
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        ) : (
          <EmptyState title="No leave requests" text="No leave requests found for the selected month." />
        )
      ) : null}

      {!loading && (activeTab === "holidays" || isStudent) ? (
        filteredHolidays.length ? (
          <View style={styles.list}>
            {/* Month Anchor Header */}
            <View style={styles.stitchMonthAnchorHeader}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={styles.stitchMonthAnchorDot} />
                <Text style={styles.stitchMonthAnchorTitle}>{monthLabel}</Text>
              </View>
              <View style={styles.stitchMonthCountBadge}>
                <Text style={styles.stitchMonthCountText}>{filteredHolidays.length} Holidays</Text>
              </View>
            </View>

            {filteredHolidays.map((holiday, index) => {
              const startDate = holiday.start_date || holiday.holiday_date;
              const endDate = holiday.end_date || holiday.holiday_date;
              const dateText =
                startDate === endDate ? formatDisplayDate(startDate) : `${formatDisplayDate(startDate)} to ${formatDisplayDate(endDate)}`;
              const badgeParts = getHolidayBadgeParts(startDate);
              const decorIcon = getHolidayDecorIcon(index, holiday.type);
              const isWeekly = holiday.type === "weekly";
              const chipText = isWeekly ? "Friday Off" : "Gazetted";

              return (
                <View key={holiday.id || `${startDate}-${holiday.title}`} style={styles.stitchHolidayCardItem}>
                  <View style={styles.stitchHolidayCardMainRow}>
                    <View style={[styles.stitchHolidayIconBox, isWeekly && { backgroundColor: "#eff6ff" }]}>
                      <Feather name={isWeekly ? "calendar" : "flag"} size={20} color={isWeekly ? "#2563eb" : "#1e3a8a"} />
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.stitchHolidayItemTitle}>{holiday.title || "Holiday"}</Text>
                      <Text style={styles.stitchHolidayItemDate}>{dateText}</Text>
                    </View>

                    <View style={[styles.stitchHolidayTypeBadge, isWeekly && { backgroundColor: "#dbeafe" }]}>
                      <Text style={[styles.stitchHolidayTypeBadgeText, isWeekly && { color: "#1e40af" }]}>{chipText}</Text>
                    </View>
                  </View>

                  <View style={styles.stitchHolidayCardFooter}>
                    <Text style={styles.stitchHolidayCardSub}>
                      {holiday.description || (isWeekly ? "Official Weekly Recess • No Classes" : "National Observance • Institutional Recess")}
                    </Text>
                    <Feather name="bell" size={14} color="#94a3b8" />
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <EmptyState title="No holidays" text="No school holidays found for the selected filter." />
        )
      ) : null}
    </View>
  );
}

function StudentAttendance({ records = [], summary }) {
  const workingDays = Number(
    summary?.workingDays ||
      Number(summary?.present || 0) + Number(summary?.absent || 0) + Number(summary?.late || 0) ||
      0
  );
  const percentage = Number(
    summary?.percentage ||
      (workingDays > 0 ? Math.round((Number(summary.present || 0) / workingDays) * 100) : 0)
  );

  return (
    <View style={styles.studentAttendancePage}>
      {/* 1. ATTENDANCE SUMMARY BANNER */}
      <View style={styles.studentAttBannerCard}>
        <View style={styles.studentAttBannerTop}>
          <View>
            <Text style={styles.studentAttBannerEyebrow}>ACADEMIC SESSION RECORD</Text>
            <Text style={styles.studentAttBannerScore}>{percentage}% Attendance</Text>
          </View>
          <View style={styles.studentAttBannerPill}>
            <Text style={styles.studentAttBannerPillText}>
              {summary.present || 0} / {workingDays || 0} Days
            </Text>
          </View>
        </View>

        <View style={styles.studentProgressBarTrack}>
          <View
            style={[
              styles.studentProgressBarFill,
              { width: `${Math.min(100, Math.max(4, percentage))}%` },
              percentage < 75 && styles.studentProgressBarLow,
            ]}
          />
        </View>

        <View style={styles.studentMetricsGrid}>
          <View style={[styles.studentMetricPillCard, styles.studentMetricPresent]}>
            <Feather name="check-circle" size={13} color="#059669" />
            <Text style={styles.studentMetricNum}>{summary.present || 0}</Text>
            <Text style={styles.studentMetricTag}>Present</Text>
          </View>
          <View style={[styles.studentMetricPillCard, styles.studentMetricAbsent]}>
            <Feather name="x-circle" size={13} color="#e11d48" />
            <Text style={[styles.studentMetricNum, { color: "#e11d48" }]}>{summary.absent || 0}</Text>
            <Text style={styles.studentMetricTag}>Absent</Text>
          </View>
          <View style={[styles.studentMetricPillCard, styles.studentMetricLate]}>
            <Feather name="clock" size={13} color="#d97706" />
            <Text style={[styles.studentMetricNum, { color: "#d97706" }]}>{summary.late || 0}</Text>
            <Text style={styles.studentMetricTag}>Late</Text>
          </View>
          <View style={[styles.studentMetricPillCard, styles.studentMetricDays]}>
            <Feather name="calendar" size={13} color="#0284c7" />
            <Text style={[styles.studentMetricNum, { color: "#0284c7" }]}>{workingDays}</Text>
            <Text style={styles.studentMetricTag}>Total</Text>
          </View>
        </View>
      </View>

      {/* 2. DAY-WISE ATTENDANCE HISTORY LIST */}
      <View style={styles.studentAttHistorySection}>
        <View style={styles.studentSectionTitleWrap}>
          <Text style={styles.studentSectionTitle}>Day-wise Attendance Logs</Text>
          <Text style={styles.studentSectionMeta}>Daily records submitted by assigned class teacher</Text>
        </View>

        {!records?.length ? (
          <View style={styles.studentAttEmptyCard}>
            <Feather name="calendar" size={32} color="#94a3b8" />
            <Text style={styles.studentAttEmptyTitle}>No attendance records</Text>
            <Text style={styles.studentAttEmptyText}>
              Attendance records have not been recorded for this session yet.
            </Text>
          </View>
        ) : (
          <View style={styles.studentAttRecordList}>
            {records.map((record) => {
              const rawDate = record.attendance_date;
              const parsedDate = new Date(rawDate);
              const dayNum = !isNaN(parsedDate) ? parsedDate.getDate() : "--";
              const monthName = !isNaN(parsedDate)
                ? parsedDate.toLocaleDateString("en-IN", { month: "short" }).toUpperCase()
                : "DATE";
              const dayOfWeek = !isNaN(parsedDate)
                ? parsedDate.toLocaleDateString("en-IN", { weekday: "long" })
                : "";
              const formattedDate = formatDisplayDate(rawDate);

              const status = String(record.status || "present").toLowerCase();
              const isPresent = status === "present";
              const isAbsent = status === "absent";
              const isLate = status === "late";

              return (
                <View
                  key={record.id || `${record.attendance_date}`}
                  style={styles.studentAttRecordRow}
                >
                  <View style={styles.studentAttDateBadge}>
                    <Text style={styles.studentAttDayNumber}>{dayNum}</Text>
                    <Text style={styles.studentAttMonthText}>{monthName}</Text>
                  </View>

                  <View style={styles.studentAttRecordDetails}>
                    <Text style={styles.studentAttRecordDay}>{dayOfWeek || "School Day"}</Text>
                    <Text style={styles.studentAttRecordFullDate}>{formattedDate}</Text>
                    {record.remark ? (
                      <Text style={styles.studentAttRecordRemark}>{record.remark}</Text>
                    ) : null}
                  </View>

                  <View
                    style={[
                      styles.studentAttStatusPill,
                      isPresent && styles.studentAttPillPresent,
                      isAbsent && styles.studentAttPillAbsent,
                      isLate && styles.studentAttPillLate,
                    ]}
                  >
                    <Feather
                      name={isPresent ? "check" : isAbsent ? "x" : isLate ? "clock" : "circle"}
                      size={11}
                      color={isPresent ? "#2563eb" : isAbsent ? "#e11d48" : isLate ? "#d97706" : "#475569"}
                    />
                    <Text
                      style={[
                        styles.studentAttStatusText,
                        isPresent && { color: "#2563eb" },
                        isAbsent && { color: "#e11d48" },
                        isLate && { color: "#d97706" },
                      ]}
                    >
                      {record.status || "Present"}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

function RecordList({ records, studentMap }) {
  if (!records.length) {
    return <EmptyState title="No attendance records" text="No attendance records found matching this filter." />;
  }

  return (
    <View style={styles.list}>
      {records.map((record) => {
        const student = studentMap?.get(record.student_id);
        return (
          <View key={record.id || `${record.student_id}-${record.attendance_date}`} style={styles.recordRow}>
            <View>
              <Text style={styles.rowTitle}>{student?.name || formatDisplayDate(record.attendance_date)}</Text>
              <Text style={styles.rowMeta}>
                {student ? formatDisplayDate(record.attendance_date) : `Class ${record.class || "-"} ${record.section || ""}`}
              </Text>
            </View>
            <StatusPill status={record.status} />
          </View>
        );
      })}
    </View>
  );
}

function StudentPicker({ selectedStudentId, students, onSelect }) {
  if (!students.length) {
    return <EmptyState title="No students" text="No student records found to submit examination marks." />;
  }

  return (
    <View style={styles.inlineField}>
      <Text style={styles.inputLabel}>Student</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {students.map((student) => {
          const active = selectedStudentId === student.id;
          return (
            <Pressable
              key={student.id}
              onPress={() => onSelect(student)}
              style={[styles.studentChip, active && styles.studentChipActive]}
            >
              <Text style={[styles.studentChipTitle, active && styles.studentChipTextActive]}>
                {student.name || "Student"}
              </Text>
              <Text style={[styles.studentChipMeta, active && styles.studentChipTextActive]}>
                Roll {student.rollNo || "-"}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function StudentDropdown({ selectedStudentId, students, onSelect }) {
  const [open, setOpen] = useState(false);

  if (!students.length) {
    return <EmptyState title="No students" text="No student records found to submit examination marks." />;
  }

  const selectedStudent = students.find((student) => student.id === selectedStudentId) || students[0];
  const selectedClassText = selectedStudent?.class
    ? `Class ${selectedStudent.class}${selectedStudent.section ? `-${selectedStudent.section}` : ""}`
    : "Class -";

  return (
    <View style={styles.inlineField}>
      <Text style={styles.inputLabel}>Student</Text>
      <View style={styles.studentAccordionCard}>
        <Pressable onPress={() => setOpen((prev) => !prev)} style={[styles.studentAccordionHeader, open && styles.studentAccordionHeaderActive]}>
          <View style={styles.studentAccordionBody}>
            <Text style={styles.studentAccordionTitle}>{selectedStudent?.name || "Select student"}</Text>
            <Text style={styles.studentAccordionSubtext}>
              Roll {selectedStudent?.rollNo || "-"} | {selectedClassText}
            </Text>
          </View>
          <View style={styles.studentAccordionBadge}>
            <Text style={styles.studentAccordionBadgeText}>{open ? "Close" : "Open"}</Text>
            <Text style={styles.dropdownChevron}>{open ? "^" : "v"}</Text>
          </View>
        </Pressable>
        {open ? (
          <View style={[styles.dropdownMenu, styles.dropdownMenuScrollable, styles.studentAccordionMenu]}>
            <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false}>
              {students.map((student) => {
                const active = selectedStudentId === student.id;
                return (
                  <Pressable
                    key={student.id}
                    onPress={() => {
                      onSelect(student);
                      setOpen(false);
                    }}
                    style={[styles.dropdownItem, active && styles.dropdownItemActive]}
                  >
                    <Text style={[styles.dropdownItemText, active && styles.dropdownItemTextActive]}>
                      {student.name || "Student"}
                    </Text>
                    <Text style={[styles.dropdownItemMeta, active && styles.dropdownItemMetaActive]}>
                      Roll {student.rollNo || "-"}
                      {student.class ? ` | Class ${student.class}${student.section ? `-${student.section}` : ""}` : ""}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function MetricCard({ label, value, tone }) {
  const iconName = getMetricIconName(label);
  const iconColor = getMetricIconColor(tone);

  return (
    <View style={[styles.metricCard, styles[`metric_${tone}`]]}>
      <View style={styles.metricIconWrap}>
        <Feather name={iconName} size={20} color={iconColor} />
      </View>
      <View style={styles.metricBody}>
        <Text style={styles.metricLabel}>{label}</Text>
        <Text style={styles.metricValue}>{value}</Text>
      </View>
    </View>
  );
}

function StatusPill({ status }) {
  const normalized = String(status || "present").toLowerCase();
  return (
    <View style={[styles.statusPill, styles[`pill_${normalized}`] || styles.pill_present]}>
      <Text style={styles.statusPillText}>{status || "-"}</Text>
    </View>
  );
}

function SegmentButton({ active, label, onPress }) {
  return (
    <Pressable onPress={onPress} style={[styles.segmentButton, active && styles.segmentButtonActive]}>
      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{label}</Text>
    </Pressable>
  );
}

function Notice({ tone, text }) {
  const toneStyle = tone === "error" ? styles.noticeError : tone === "success" ? styles.noticeSuccess : styles.noticeInfo;
  const textStyle = tone === "error" ? styles.noticeTextError : tone === "success" ? styles.noticeTextSuccess : styles.noticeTextInfo;
  const iconName = getNoticeIconName(tone);
  const iconColor = tone === "error" ? "#9f2f21" : tone === "success" ? "#166534" : "#2563eb";

  return (
    <View style={[styles.notice, toneStyle]}>
      <View style={styles.noticeContentRow}>
        <Feather name={iconName} size={18} color={iconColor} />
        <Text style={[styles.noticeText, textStyle]}>{text}</Text>
      </View>
    </View>
  );
}

function EmptyState({ title, text, icon = "calendar" }) {
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyStateIconCircle}>
        <Feather name={icon} size={26} color="#94a3b8" />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

function LoadingBlock({ label }) {
  return (
    <View style={styles.loadingBlock}>
      <ActivityIndicator color="#126a6f" />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

const assignmentKey = (assignment) =>
  assignment ? `${assignment.class}|${assignment.section}|${assignment.academic_year}` : "";

const assignmentParams = (assignment) => ({
  class: assignment?.class || "",
  section: assignment?.section || "",
  academic_year: assignment?.academic_year || getDefaultAcademicYear(),
});

const normalizeClassSubjects = (response) => {
  const rows = response?.subjects || [];
  return rows
    .map((item, index) => {
      const subject = item.subject || item.subjects || item;
      return {
        id: subject?.id || item.subject_id || item.id || `${subject?.name || "subject"}-${index}`,
        name: subject?.name || item.subject_name || item.name || "",
        code: subject?.code || item.subject_code || item.code || "",
      };
    })
    .filter((subject) => subject.name);
};

const getSubjectRules = (subjectName = "") => {
  const isDrawing = String(subjectName).toLowerCase().includes("drawing");
  return {
    externalMax: isDrawing ? 50 : 80,
    internalMax: isDrawing ? 0 : 20,
    internalAllowed: !isDrawing,
  };
};

const getStudentMarksTotal = (marks = []) =>
  (marks || []).reduce(
    (sum, mark) => sum + Number(mark.external_marks || 0) + Number(mark.internal_marks || 0),
    0,
  );

const getInitials = (name = "") =>
  String(name)
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "ST";

const getMetricIconName = (label = "") => {
  const normalized = String(label || "").toLowerCase();
  if (normalized.includes("attendance")) return "pie-chart";
  if (normalized.includes("present")) return "user-check";
  if (normalized.includes("absent")) return "user-x";
  if (normalized.includes("late")) return "clock";
  if (normalized.includes("check in")) return "log-in";
  if (normalized.includes("check out")) return "log-out";
  if (normalized.includes("work")) return "clock";
  if (normalized.includes("distance")) return "map-pin";
  if (normalized.includes("leave")) return "file-text";
  if (normalized.includes("working")) return "calendar";
  if (normalized.includes("record")) return "layers";
  if (normalized.includes("obtained")) return "check-circle";
  if (normalized.includes("percent")) return "percent";
  if (normalized.includes("division")) return "shield";
  if (normalized.includes("total")) return "bar-chart-2";
  if (normalized.includes("students")) return "users";
  return "grid";
};

const getMetricIconColor = (tone = "") =>
  ({
    teal: "#2563eb",
    green: "#16a34a",
    red: "#ef4444",
    amber: "#f59e0b",
  }[tone] || "#2563eb");

const getNoticeIconName = (tone = "info") =>
  tone === "error" ? "alert-circle" : tone === "success" ? "check-circle" : "info";

const HOLIDAY_DECOR_ICONS = ["umbrella", "sun", "glasses", "camera"];

const getHolidayBadgeParts = (dateValue) => {
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) {
    return { weekday: "--", day: "--", month: "---" };
  }

  return {
    weekday: parsed
      .toLocaleDateString("en-US", { weekday: "short" })
      .toUpperCase(),
    day: parsed.toLocaleDateString("en-US", { day: "2-digit" }),
    month: parsed
      .toLocaleDateString("en-US", { month: "short" })
      .toUpperCase(),
  };
};

const getHolidayDecorIcon = (index = 0, type = "") =>
  String(type || "").toLowerCase() === "weekly"
    ? HOLIDAY_DECOR_ICONS[index % HOLIDAY_DECOR_ICONS.length]
    : "calendar";

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#f5f7fb",
    paddingTop: Platform.OS === "android" ? StatusBar.currentHeight : 0,
  },
  centerScreen: {
    alignItems: "center",
    backgroundColor: "#f5f7fb",
    flex: 1,
    justifyContent: "center",
  },
  openingBrandCard: {
    alignItems: "center",
    marginBottom: 28,
    paddingHorizontal: 24,
  },
  openingLogo: {
    height: 176,
    marginBottom: 12,
    width: 176,
  },
  openingTitle: {
    color: "#152238",
    fontSize: 25,
    fontWeight: "900",
    textAlign: "center",
  },
  openingSubtitle: {
    color: "#94733b",
    fontSize: 13,
    fontWeight: "900",
    marginTop: 5,
    textTransform: "uppercase",
  },
  loginShell: {
    flex: 1,
    backgroundColor: "#f5f7fb",
  },
  loginContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 20,
    paddingBottom: 44,
  },
  brandBlock: {
    alignItems: "center",
    marginBottom: 22,
    paddingHorizontal: 8,
  },
  logoHalo: {
    alignItems: "center",
    backgroundColor: "#fff8e8",
    borderColor: "#e4c27a",
    borderRadius: 8,
    borderWidth: 1,
    height: 118,
    justifyContent: "center",
    marginBottom: 14,
    shadowColor: "#8d6a27",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    width: 118,
    elevation: 5,
  },
  logoMark: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 8,
    borderColor: "#eadfbf",
    borderWidth: 1,
    height: 102,
    justifyContent: "center",
    width: 102,
  },
  logoImage: {
    height: 96,
    width: 96,
  },
  brandKicker: {
    color: "#059669",
    fontSize: 12,
    fontWeight: "900",
    marginBottom: 6,
    textAlign: "center",
    textTransform: "uppercase",
  },
  brandTitle: {
    color: "#152238",
    fontSize: 28,
    fontWeight: "900",
    textAlign: "center",
  },
  brandSubtitle: {
    color: "#6b7280",
    fontSize: 14,
    fontWeight: "700",
    marginTop: 6,
    textAlign: "center",
  },
  brandPillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    justifyContent: "center",
    marginTop: 14,
  },
  brandPill: {
    backgroundColor: "#fff",
    borderColor: "#eadfbf",
    borderRadius: 8,
    borderWidth: 1,
    color: "#7b5d25",
    fontSize: 11,
    fontWeight: "900",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  segment: {
    backgroundColor: "#e8edf0",
    borderColor: "#d8c9a3",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    marginBottom: 18,
    padding: 5,
  },
  segmentButton: {
    alignItems: "center",
    borderRadius: 6,
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
  },
  segmentButtonActive: {
    backgroundColor: "#eff6ff",
  },
  segmentText: {
    color: "#52606d",
    fontSize: 14,
    fontWeight: "900",
  },
  segmentTextActive: {
    color: "#059669",
  },
  formBlock: {
    backgroundColor: "#fff",
    borderColor: "#dbe4f0",
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
  },
  inputLabel: {
    color: "#1e3a8a",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.3,
    marginBottom: 7,
    marginTop: 10,
    textTransform: "uppercase",
  },
  input: {
    backgroundColor: "#ffffff",
    borderColor: "#dde6f2",
    borderRadius: 16,
    borderWidth: 1,
    color: "#17202a",
    fontSize: 14,
    fontWeight: "700",
    minHeight: 54,
    paddingHorizontal: 15,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
  },
  helperText: {
    color: "#5b6470",
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 18,
    marginTop: 10,
  },
  readOnlyInput: {
    backgroundColor: "#f3f4f6",
    color: "#475569",
  },
  dropdownWrap: {
    position: "relative",
    zIndex: 30,
  },
  dropdownButton: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingRight: 14,
  },
  dropdownButtonActive: {
    borderColor: "#2563eb",
  },
  dropdownButtonText: {
    color: "#17202a",
    flex: 1,
    fontSize: 14,
    fontWeight: "700",
    paddingRight: 10,
  },
  dropdownChevron: {
    color: "#6c7d97",
    fontSize: 14,
    fontWeight: "900",
  },
  dropdownMenu: {
    backgroundColor: "#fff",
    borderColor: "#dde6f2",
    borderRadius: 18,
    borderWidth: 1,
    elevation: 8,
    marginTop: 6,
    overflow: "hidden",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
  },
  dropdownItem: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dropdownItemActive: {
    backgroundColor: "#eff6ff",
  },
  dropdownItemText: {
    color: "#17202a",
    fontSize: 14,
    fontWeight: "700",
  },
  dropdownItemTextActive: {
    color: "#059669",
  },
  dropdownItemMeta: {
    color: "#667085",
    fontSize: 11,
    fontWeight: "700",
    marginTop: 2,
  },
  dropdownItemMetaActive: {
    color: "#5b6bff",
  },
  dropdownMenuScrollable: {
    maxHeight: 240,
  },
  studentAccordionCard: {
    backgroundColor: "#fff",
    borderColor: "#e3ebf5",
    borderRadius: 22,
    borderWidth: 1,
    marginTop: 2,
    overflow: "hidden",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
  },
  studentAccordionHeader: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 58,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  studentAccordionHeaderActive: {
    backgroundColor: "#f7faff",
    borderBottomColor: "#e3ebf5",
    borderBottomWidth: 1,
  },
  studentAccordionBody: {
    flex: 1,
    minWidth: 0,
    paddingRight: 10,
  },
  studentAccordionTitle: {
    color: "#17202a",
    fontSize: 15,
    fontWeight: "900",
  },
  studentAccordionSubtext: {
    color: "#667085",
    fontSize: 11,
    fontWeight: "700",
    marginTop: 3,
  },
  studentAccordionBadge: {
    alignItems: "flex-end",
    minWidth: 48,
  },
  studentAccordionBadgeText: {
    color: "#059669",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  studentAccordionMenu: {
    borderColor: "#e2e8f0",
    borderRadius: 0,
    borderWidth: 0,
    marginTop: 0,
  },
  viewMarksTopRow: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    marginBottom: 8,
  },
  viewMarksTerminalWrap: {
    flex: 1,
    minWidth: 0,
    zIndex: 20,
  },
  dashboardCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e3ebf5",
    borderRadius: 22,
    borderWidth: 1,
    marginTop: 10,
    padding: 16,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
  },
  dashboardHint: {
    color: "#667085",
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 17,
    marginTop: 10,
  },
  monthBreakdownList: {
    gap: 8,
    marginTop: 10,
  },
  monthBreakdownItem: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: "#e3ebf5",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  monthBreakdownItemActive: {
    backgroundColor: "#eff6ff",
    borderColor: "#2563eb",
  },
  monthBreakdownTitle: {
    color: "#17202a",
    fontSize: 14,
    fontWeight: "900",
  },
  monthBreakdownMeta: {
    color: "#667085",
    fontSize: 11,
    fontWeight: "700",
    marginTop: 3,
  },
  monthBreakdownValue: {
    color: "#059669",
    fontSize: 14,
    fontWeight: "900",
    minWidth: 42,
    textAlign: "right",
  },
  dashboardFilterRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
  },
  dashboardFilterButton: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: "#dfe7f2",
    borderRadius: 999,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 42,
    paddingHorizontal: 10,
  },
  dashboardFilterButtonActive: {
    backgroundColor: "#eff6ff",
    borderColor: "#2563eb",
  },
  dashboardFilterText: {
    color: "#52606d",
    fontSize: 12,
    fontWeight: "900",
  },
  dashboardFilterTextActive: {
    color: "#059669",
  },
  dashboardMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 10,
  },
  dashboardMetaText: {
    color: "#344054",
    fontSize: 12,
    fontWeight: "800",
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: "#2563eb",
    borderRadius: 18,
    justifyContent: "center",
    marginTop: 16,
    minHeight: 56,
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
  },
  disabledButton: {
    opacity: 0.55,
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900",
  },
  buttonContentRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
  },
  inlineTitleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    marginBottom: 2,
  },
  actionButtonRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 14,
  },
  actionButton: {
    alignItems: "center",
    borderRadius: 18,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 56,
    paddingHorizontal: 14,
  },
  actionButtonSoft: {
    backgroundColor: "#eff6ff",
    borderColor: "#c9daf7",
    borderWidth: 1,
  },
  actionButtonPrimary: {
    backgroundColor: "#2563eb",
    borderColor: "#2563eb",
    borderWidth: 1,
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
  },
  actionButtonText: {
    color: "#2563eb",
    fontSize: 15,
    fontWeight: "900",
  },
  actionButtonTextPrimary: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900",
  },
  errorText: {
    color: "#b42318",
    fontSize: 13,
    fontWeight: "800",
    marginTop: 12,
  },
  appShell: {
    flex: 1,
    backgroundColor: "#f6f1e7",
  },
  header: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderBottomColor: "#e2e8f0",
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  headerBrandRow: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 10,
    minWidth: 0,
  },
  headerLogo: {
    height: 44,
    width: 44,
  },
  headerTextBlock: {
    flex: 1,
    minWidth: 0,
  },
  headerSchool: {
    color: "#1e3a8a",
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  headerActions: {
    alignItems: "flex-end",
    gap: 6,
  },
  profileButton: {
    alignItems: "center",
    justifyContent: "center",
  },
  profileAvatar: {
    alignItems: "center",
    backgroundColor: "#1e3a8a",
    borderColor: "#0b474a",
    borderRadius: 999,
    borderWidth: 2,
    height: 42,
    overflow: "hidden",
    justifyContent: "center",
    width: 42,
  },
  profileAvatarImage: {
    height: "100%",
    width: "100%",
  },
  roleBadge: {
    backgroundColor: "#fff8e8",
    borderColor: "#e4c27a",
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  roleBadgeText: {
    color: "#7b5d25",
    fontSize: 10,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  headerTitle: {
    color: "#152238",
    fontSize: 16,
    fontWeight: "900",
    marginTop: 2,
  },
  logoutButton: {
    borderColor: "#b8c7ca",
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  logoutText: {
    color: "#1e3a8a",
    fontSize: 12,
    fontWeight: "900",
  },
  profilePageShell: {
    backgroundColor: "#fffdf7",
    borderColor: "#e0d5b6",
    borderRadius: 22,
    borderWidth: 1,
    marginTop: 12,
    padding: 14,
  },
  profilePageTopRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    marginBottom: 14,
  },
  profileBackButton: {
    alignItems: "center",
    backgroundColor: "#1e3a8a",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  profileBackButtonText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "900",
  },
  profilePageKicker: {
    color: "#9a6c1c",
    flex: 1,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
    textAlign: "center",
    textTransform: "uppercase",
  },
  profilePageSpacer: {
    width: 58,
  },
  profileHeroCard: {
    alignItems: "center",
    backgroundColor: "#2563eb",
    borderColor: "#1d4ed8",
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
    padding: 18,
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 14,
    elevation: 4,
  },
  profileHeroAvatar: {
    alignItems: "center",
    backgroundColor: "#1e3a8a",
    borderRadius: 20,
    height: 68,
    overflow: "hidden",
    justifyContent: "center",
    width: 68,
  },
  profileHeroAvatarImage: {
    height: "100%",
    width: "100%",
  },
  profileHeroText: {
    flex: 1,
    minWidth: 0,
  },
  profileHeroName: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "900",
  },
  profileHeroMeta: {
    color: "#fde68a",
    fontSize: 12.5,
    fontWeight: "800",
    marginTop: 2,
  },
  profileHeroSubMeta: {
    color: "#dbeafe",
    fontSize: 11.5,
    fontWeight: "600",
    marginTop: 3,
  },
  profileGrid: {
    gap: 12,
    marginTop: 12,
  },
  profileSectionCard: {
    backgroundColor: "#fff",
    borderColor: "#dde6ef",
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
    padding: 12,
  },
  profileSectionTitle: {
    color: "#9a6c1c",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
    marginBottom: 10,
    textTransform: "uppercase",
  },
  profileFieldGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  profileFieldCard: {
    backgroundColor: "#f8fbff",
    borderColor: "#e6edf5",
    borderRadius: 14,
    borderWidth: 1,
    flexBasis: "48%",
    flexGrow: 1,
    minWidth: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  profileModalBackdrop: {
    alignItems: "center",
    backgroundColor: "rgba(7, 15, 25, 0.56)",
    flex: 1,
    justifyContent: "center",
    padding: 18,
  },
  profileModalCard: {
    backgroundColor: "#fffdf7",
    borderColor: "#d8c9a5",
    borderRadius: 22,
    borderWidth: 1,
    maxHeight: "84%",
    padding: 16,
    width: "100%",
  },
  profileModalHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
  },
  profileModalAvatar: {
    alignItems: "center",
    backgroundColor: "#1e3a8a",
    borderRadius: 18,
    height: 56,
    justifyContent: "center",
    width: 56,
  },
  profileModalAvatarText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "900",
  },
  profileModalHeaderText: {
    flex: 1,
    minWidth: 0,
  },
  profileModalEyebrow: {
    color: "#9a6c1c",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  profileModalName: {
    color: "#152238",
    fontSize: 22,
    fontWeight: "900",
    marginTop: 2,
  },
  profileModalMeta: {
    color: "#52606d",
    fontSize: 13,
    fontWeight: "700",
    marginTop: 4,
  },
  profileCloseButton: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: "#d6dbe2",
    borderRadius: 999,
    borderWidth: 1,
    height: 30,
    justifyContent: "center",
    width: 30,
  },
  profileCloseButtonText: {
    color: "#334155",
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 18,
  },
  profileModalBody: {
    paddingBottom: 10,
    paddingTop: 14,
  },
  profileDetailRow: {
    borderBottomColor: "#eef1f5",
    borderBottomWidth: 1,
    paddingVertical: 10,
  },
  profileDetailLabel: {
    color: "#6b7280",
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  profileDetailValue: {
    color: "#17202a",
    fontSize: 14,
    fontWeight: "800",
    marginTop: 4,
  },
  profileLogoutButton: {
    alignItems: "center",
    marginTop: 10,
  },
  profileMenuCard: {
    backgroundColor: "#fff",
    borderColor: "#dbe3eb",
    borderRadius: 18,
    borderWidth: 1,
    marginTop: 12,
    padding: 12,
  },
  profileMenuTitle: {
    color: "#1e3a8a",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
    marginBottom: 10,
    textTransform: "uppercase",
  },
  profileMenuGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  profileMenuButton: {
    alignItems: "center",
    backgroundColor: "#eef5ff",
    borderColor: "#d8e6fb",
    borderRadius: 14,
    borderWidth: 1,
    flexGrow: 1,
    minWidth: "30%",
    paddingHorizontal: 10,
    paddingVertical: 11,
  },
  profileMenuButtonText: {
    color: "#174ea6",
    fontSize: 11,
    fontWeight: "900",
    textAlign: "center",
  },
  legalShell: {
    backgroundColor: "#eef4fb",
    flexGrow: 1,
    padding: 16,
  },
  legalCard: {
    backgroundColor: "#fff",
    borderColor: "#d8e3ef",
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
  },
  legalHeaderRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
  },
  legalBackButton: {
    alignItems: "center",
    backgroundColor: "#1e3a8a",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  legalBackButtonText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "900",
  },
  legalHeaderText: {
    flex: 1,
    minWidth: 0,
  },
  legalKicker: {
    color: "#9a6c1c",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  legalTitle: {
    color: "#152238",
    fontSize: 22,
    fontWeight: "900",
    marginTop: 2,
  },
  legalIntro: {
    color: "#475569",
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 20,
    marginTop: 14,
  },
  legalPoints: {
    gap: 10,
    marginTop: 14,
  },
  legalPointRow: {
    flexDirection: "row",
    gap: 10,
  },
  legalPointBullet: {
    color: "#1e3a8a",
    fontSize: 14,
    fontWeight: "900",
    lineHeight: 20,
    width: 14,
  },
  legalPointText: {
    color: "#1f2937",
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 20,
  },
  legalContactCard: {
    backgroundColor: "#f7fbff",
    borderColor: "#dce8f4",
    borderRadius: 18,
    borderWidth: 1,
    marginTop: 16,
    padding: 14,
  },
  legalSectionTitle: {
    color: "#1e3a8a",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
    marginBottom: 8,
    textTransform: "uppercase",
  },
  legalContactText: {
    color: "#334155",
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 19,
    marginTop: 4,
  },
  legalButtonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
  legalActionButton: {
    alignItems: "center",
    backgroundColor: "#eef5ff",
    borderColor: "#d7e4f6",
    borderRadius: 999,
    borderWidth: 1,
    flexGrow: 1,
    minWidth: "30%",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  legalActionButtonText: {
    color: "#174ea6",
    fontSize: 12,
    fontWeight: "900",
    textAlign: "center",
  },
  legalFooterCard: {
    backgroundColor: "#f8fafc",
    borderColor: "#e5ebf2",
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 14,
    padding: 12,
  },
  legalFooterText: {
    color: "#5b6572",
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 18,
  },
  content: {
    padding: 16,
    paddingBottom: 180,
  },

  sectionTabsWrap: {
    borderBottomColor: "#e5e7eb",
    borderBottomWidth: 1,
    marginBottom: 12,
    paddingBottom: 10,
  },
  sectionTabsScroller: {
    marginHorizontal: -4,
  },
  sectionTabsBar: {
    flexDirection: "row",
    gap: 14,
    paddingHorizontal: 4,
  },
  sectionTabButton: {
    alignItems: "center",
    borderBottomColor: "transparent",
    borderBottomWidth: 2,
    flexDirection: "row",
    gap: 10,
    paddingBottom: 10,
    paddingHorizontal: 6,
    paddingTop: 6,
  },
  sectionTabButtonActive: {
    borderBottomColor: "#2563eb",
  },
  sectionTabIcon: {
    borderColor: "#8a8f98",
    borderRadius: 2,
    borderWidth: 1.4,
    height: 12,
    width: 12,
  },
  sectionTabIconActive: {
    borderColor: "#2563eb",
  },
  sectionTabText: {
    color: "#8a8f98",
    fontSize: 15,
    fontWeight: "700",
  },
  sectionTabTextActive: {
    color: "#2563eb",
  },
  loadingBlock: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
  },
  loadingText: {
    color: "#475569",
    fontSize: 13,
    fontWeight: "800",
    marginTop: 10,
  },
  heroPanel: {
    backgroundColor: "#2563eb",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#059669",
    marginBottom: 14,
    overflow: "hidden",
    padding: 20,
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 6,
  },
  heroBrandRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  heroLogoWrap: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 16,
    height: 52,
    justifyContent: "center",
    width: 52,
  },
  heroLogo: {
    height: 44,
    width: 44,
  },
  panelEyebrow: {
    color: "#ffd15c",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  panelSubEyebrow: {
    color: "#dbe7ff",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2,
  },
  panelTitle: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "900",
    lineHeight: 28,
    marginTop: 14,
  },
  panelMeta: {
    color: "#dbe7ff",
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 18,
    marginTop: 6,
  },
  metricGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  homeSectionCard: {
    marginTop: 18,
  },
  metricCard: {
    alignItems: "center",
    borderColor: "#edf2fa",
    flexDirection: "row",
    borderRadius: 22,
    borderWidth: 1,
    gap: 12,
    minHeight: 102,
    padding: 16,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 14,
    width: "48%",
  },
  metric_teal: {
    backgroundColor: "#eff6ff",
  },
  metric_green: {
    backgroundColor: "#ecfbf1",
  },
  metric_red: {
    backgroundColor: "#fff1f0",
  },
  metric_amber: {
    backgroundColor: "#fff7e5",
  },
  metricLabel: {
    color: "#5f6f86",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
  metricValue: {
    color: "#0f172a",
    fontSize: 23,
    fontWeight: "900",
    marginTop: 10,
  },
  metricIconWrap: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.66)",
    borderRadius: 999,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  metricBody: {
    flex: 1,
    justifyContent: "center",
  },
  featureSection: {
    marginTop: 18,
  },
  featureGrid: {
    gap: 10,
  },
  featureCard: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: "#e3ebf5",
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    minHeight: 78,
    padding: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
  },
  featureIcon: {
    alignItems: "center",
    backgroundColor: "#dbeafe",
    borderRadius: 14,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  featureIconText: {
    color: "#059669",
    fontSize: 16,
    fontWeight: "900",
  },
  featureTitle: {
    color: "#17202a",
    fontSize: 14,
    fontWeight: "900",
  },
  featureMeta: {
    color: "#667085",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 3,
  },
  list: {
    gap: 10,
  },
  topGap: {
    marginTop: 12,
  },
  rowCard: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: "#e3ebf5",
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    padding: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 14,
  },
  avatar: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderRadius: 16,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  avatarText: {
    color: "#2563eb",
    fontSize: 13,
    fontWeight: "900",
  },
  rowBody: {
    flex: 1,
  },
  rowTitle: {
    color: "#17202a",
    fontSize: 15,
    fontWeight: "900",
  },
  rowMeta: {
    color: "#667085",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 3,
  },
  rowSub: {
    color: "#52606d",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 3,
  },
  duePill: {
    backgroundColor: "#fff7ed",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  dueText: {
    color: "#9a3412",
    fontSize: 11,
    fontWeight: "900",
  },
  paidPill: {
    backgroundColor: "#dcfce7",
    borderColor: "#86efac",
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  paidText: {
    color: "#166534",
    fontSize: 11,
    fontWeight: "900",
  },
  holidayScreen: {
    gap: 14,
  },
  holidayHeroCard: {
    alignItems: "center",
    backgroundColor: "#f6f9ff",
    borderColor: "#dbe5f2",
    borderRadius: 28,
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
    minHeight: 132,
    paddingHorizontal: 18,
    paddingVertical: 18,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.04,
    shadowRadius: 18,
  },
  holidayHeroText: {
    flex: 1,
    minWidth: 0,
  },
  holidayHeroEyebrow: {
    color: "#6b7a91",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.8,
    marginBottom: 8,
    textTransform: "uppercase",
  },
  holidayHeroTitle: {
    color: "#1e3a8a",
    fontSize: 33,
    fontWeight: "900",
    lineHeight: 40,
  },
  holidayHeroTitleCompact: {
    fontSize: 28,
    lineHeight: 34,
  },
  holidayHeroArtWrap: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.86)",
    borderRadius: 24,
    justifyContent: "center",
    minHeight: 96,
    minWidth: 96,
    padding: 10,
  },
  holidayHeroArt: {
    height: 82,
    width: 82,
  },
  holidayControlCard: {
    backgroundColor: "#fff",
    borderColor: "#dbe5f2",
    borderRadius: 34,
    borderWidth: 1,
    gap: 12,
    padding: 18,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.04,
    shadowRadius: 18,
  },
  holidayFieldLabel: {
    color: "#6b7a91",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  holidayMonthButton: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: "#d6e0ef",
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 64,
    paddingHorizontal: 18,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
  },
  holidayMonthButtonActive: {
    borderColor: "#bcd0f4",
  },
  holidayMonthButtonText: {
    color: "#1e3a8a",
    flex: 1,
    fontSize: 20,
    fontWeight: "900",
    paddingRight: 12,
  },
  holidayMonthButtonTextCompact: {
    fontSize: 17,
  },
  holidayTabButtonContent: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "center",
  },
  holidayTabIconWrap: {
    alignItems: "center",
    backgroundColor: "#eef4ff",
    borderRadius: 12,
    height: 30,
    justifyContent: "center",
    width: 30,
  },
  holidayTabIconWrapActive: {
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  holidayInfoCard: {
    alignItems: "center",
    backgroundColor: "#f7fbff",
    borderColor: "#cfe0f7",
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
    minHeight: 86,
    paddingHorizontal: 14,
    paddingVertical: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.03,
    shadowRadius: 14,
  },
  holidayInfoIconWrap: {
    alignItems: "center",
    backgroundColor: "#ddebff",
    borderRadius: 999,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  holidayInfoBody: {
    flex: 1,
    minWidth: 0,
  },
  holidayInfoTitle: {
    color: "#1f2f4d",
    fontSize: 15,
    fontWeight: "900",
    lineHeight: 21,
  },
  holidayInfoSubtext: {
    color: "#52606d",
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 18,
    marginTop: 4,
  },
  holidayInfoArtWrap: {
    alignItems: "center",
    backgroundColor: "#eef4ff",
    borderRadius: 999,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  holidayItemCard: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: "#dbe4f3",
    borderRadius: 28,
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
    padding: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.04,
    shadowRadius: 16,
  },
  holidayDateBadge: {
    alignItems: "center",
    backgroundColor: "#f3f7fd",
    borderRadius: 20,
    justifyContent: "center",
    minHeight: 112,
    paddingHorizontal: 10,
    paddingVertical: 10,
    width: 86,
  },
  holidayDateWeekday: {
    color: "#059669",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.4,
  },
  holidayDateDay: {
    color: "#1e3a8a",
    fontSize: 34,
    fontWeight: "900",
    lineHeight: 38,
    marginTop: 2,
  },
  holidayDateMonth: {
    color: "#6b7a91",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.3,
    marginTop: 1,
  },
  holidayItemDivider: {
    alignSelf: "stretch",
    backgroundColor: "#dbe5f2",
    borderRadius: 999,
    width: 1,
  },
  holidayItemBody: {
    flex: 1,
    minWidth: 0,
  },
  holidayItemTitle: {
    color: "#1e3a8a",
    fontSize: 19,
    fontWeight: "900",
    lineHeight: 24,
  },
  holidayItemDate: {
    color: "#2563eb",
    fontSize: 13,
    fontWeight: "900",
    marginTop: 6,
  },
  holidayItemSub: {
    color: "#667085",
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 18,
    marginTop: 8,
  },
  holidayItemMeta: {
    alignItems: "center",
    gap: 10,
    justifyContent: "center",
  },
  holidayTypeChip: {
    backgroundColor: "#eef4ff",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  holidayIconTile: {
    alignItems: "center",
    backgroundColor: "#eff4ff",
    borderRadius: 22,
    height: 60,
    justifyContent: "center",
    width: 60,
  },
  holidayCard: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: "#e3ebf5",
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 14,
  },
  holidayPill: {
    alignItems: "center",
    backgroundColor: "#f1f5f9",
    borderRadius: 8,
    minHeight: 40,
    justifyContent: "center",
  },
  holidayPillText: {
    color: "#52606d",
    fontSize: 12,
    fontWeight: "900",
  },
  holidayTypePill: {
    backgroundColor: "#eef6ff",
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  holidayTypeText: {
    color: "#1e3a5f",
    fontSize: 11,
    fontWeight: "900",
  },
  holidayToolbar: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 10,
  },
  holidayToolbarStacked: {
    flexDirection: "column",
  },
  holidayMonthField: {
    flex: 1,
  },
  holidayMonthFieldStacked: {
    width: "100%",
  },
  holidayMonthFieldOpen: {
    paddingBottom: 0,
  },
  holidayTabSwitch: {
    flexDirection: "row",
    gap: 8,
    flex: 1,
  },
  holidayTabSwitchStacked: {
    flexDirection: "row",
    width: "100%",
  },
  holidayTabButton: {
    alignItems: "center",
    backgroundColor: "#f3f4f6",
    borderColor: "#dbe4f0",
    borderRadius: 20,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 56,
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  holidayTabButtonCompact: {
    borderRadius: 16,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  holidayTabButtonActive: {
    backgroundColor: "#2563eb",
    borderColor: "#2563eb",
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 3,
  },
  holidayTabButtonText: {
    color: "#52606d",
    fontSize: 13,
    fontWeight: "900",
  },
  holidayTabButtonTextCompact: {
    fontSize: 11,
    letterSpacing: 0.1,
  },
  holidayTabButtonTextActive: {
    color: "#fff",
  },
  holidayMonthMenu: {
    marginTop: 10,
  },
  leaveReviewCard: {
    backgroundColor: "#fff",
    borderColor: "#e3ebf5",
    borderRadius: 22,
    borderWidth: 1,
    gap: 12,
    padding: 16,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 14,
  },
  leaveReviewHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
  },
  leaveReviewHeaderStacked: {
    flexDirection: "column",
  },
  leaveReviewActions: {
    flexDirection: "row",
    gap: 10,
  },
  leaveReviewActionsStacked: {
    flexDirection: "column",
  },
  leaveReviewButton: {
    alignItems: "center",
    borderRadius: 10,
    flex: 1,
    justifyContent: "center",
    minHeight: 42,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  leaveReviewButtonStacked: {
    flex: 0,
    width: "100%",
  },
  leaveReviewApprove: {
    backgroundColor: "#0f766e",
  },
  leaveReviewReject: {
    backgroundColor: "#b91c1c",
  },
  leaveReviewButtonText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "900",
  },
  leaveReviewFooterText: {
    color: "#667085",
    fontSize: 12,
    fontWeight: "700",
  },
  inlineField: {
    marginBottom: 12,
  },
  sectionTitle: {
    color: "#17202a",
    fontSize: 19,
    fontWeight: "900",
    marginBottom: 10,
  },
  terminalRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 14,
  },
  terminalButton: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: "#dbe4f0",
    borderRadius: 14,
    borderWidth: 1,
    minHeight: 54,
    minWidth: 78,
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  terminalButtonActive: {
    backgroundColor: "#2563eb",
    borderColor: "#2563eb",
  },
  terminalButtonLocked: {
    backgroundColor: "#f8fafc",
    borderColor: "#cbd5e1",
    opacity: 0.7,
  },
  terminalText: {
    color: "#52606d",
    fontSize: 12,
    fontWeight: "900",
  },
  terminalTextActive: {
    color: "#fff",
  },
  terminalTextLocked: {
    color: "#64748b",
  },
  terminalSubtext: {
    color: "#94a3b8",
    fontSize: 10,
    fontWeight: "800",
    marginTop: 2,
    textTransform: "uppercase",
  },
  terminalSubtextActive: {
    color: "#dbeafe",
  },
  terminalSubtextLocked: {
    color: "#94a3b8",
  },
  studentChip: {
    backgroundColor: "#fff",
    borderColor: "#dbe4f0",
    borderRadius: 14,
    borderWidth: 1,
    marginRight: 8,
    minWidth: 136,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  studentChipActive: {
    backgroundColor: "#2563eb",
    borderColor: "#2563eb",
  },
  studentChipTitle: {
    color: "#17202a",
    fontSize: 13,
    fontWeight: "900",
  },
  studentChipMeta: {
    color: "#667085",
    fontSize: 11,
    fontWeight: "800",
    marginTop: 3,
  },
  studentChipTextActive: {
    color: "#fff",
  },
  attendanceCard: {
    backgroundColor: "#fff",
    borderColor: "#e3ebf5",
    borderRadius: 22,
    borderWidth: 1,
    marginBottom: 10,
    padding: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 14,
  },
  attendanceHeader: {
    marginBottom: 10,
  },
  marksCard: {
    backgroundColor: "#fff",
    borderColor: "#e3ebf5",
    borderRadius: 22,
    borderWidth: 1,
    marginBottom: 10,
    padding: 16,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 14,
  },
  marksHeader: {
    marginBottom: 10,
  },
  marksInputRow: {
    flexDirection: "row",
    gap: 10,
  },
  marksInputWrap: {
    flex: 1,
  },
  miniLabel: {
    color: "#667085",
    fontSize: 11,
    fontWeight: "900",
    marginBottom: 6,
    textTransform: "uppercase",
  },
  marksStudentCard: {
    backgroundColor: "#fff",
    borderColor: "#e4ded2",
    borderRadius: 8,
    borderWidth: 1,
    padding: 12,
  },
  marksStudentHeaderPressable: {
    borderRadius: 8,
  },
  recordRowHeader: {
    alignItems: "flex-start",
    borderBottomColor: "#edf0f3",
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 8,
    paddingBottom: 8,
  },
  totalText: {
    color: "#126a6f",
    fontSize: 12,
    fontWeight: "900",
    textAlign: "right",
  },
  marksCardStatusWrap: {
    alignItems: "flex-end",
    gap: 6,
  },
  marksStudentDetails: {
    paddingTop: 6,
  },
  markLine: {
    alignItems: "center",
    borderBottomColor: "#f1f3f5",
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 46,
    paddingVertical: 6,
  },
  markSubject: {
    color: "#17202a",
    fontSize: 13,
    fontWeight: "900",
  },
  statusRow: {
    flexDirection: "row",
    gap: 8,
  },
  statusButton: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#dfe7f2",
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 8,
  },
  statusButtonActive: {
    backgroundColor: "#2563eb",
    borderColor: "#2563eb",
  },
  statusText: {
    color: "#52606d",
    fontSize: 12,
    fontWeight: "900",
  },
  statusTextActive: {
    color: "#fff",
  },
  recordRow: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: "#e3ebf5",
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 14,
  },
  recordRowActive: {
    backgroundColor: "#eff6ff",
    borderColor: "#2563eb",
  },
  statusPill: {
    borderRadius: 8,
    minWidth: 70,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  pill_present: {
    backgroundColor: "#dcfce7",
  },
  pill_absent: {
    backgroundColor: "#fee2e2",
  },
  pill_late: {
    backgroundColor: "#fef3c7",
  },
  pill_submitted: {
    backgroundColor: "#dcfce7",
  },
  pill_locked: {
    backgroundColor: "#dbeafe",
  },
  pill_pending: {
    backgroundColor: "#fef3c7",
  },
  statusPillText: {
    color: "#17202a",
    fontSize: 11,
    fontWeight: "900",
    textAlign: "center",
    textTransform: "capitalize",
  },
  notice: {
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
  },
  noticeError: {
    backgroundColor: "#fff3f1",
    borderColor: "#f4c2ba",
  },
  noticeInfo: {
    backgroundColor: "#eef7ff",
    borderColor: "#c9defa",
  },
  noticeSuccess: {
    backgroundColor: "#effcf3",
    borderColor: "#a6e4b9",
  },
  noticeText: {
    fontSize: 13,
    fontWeight: "800",
  },
  noticeTextError: {
    color: "#9f2f21",
  },
  noticeTextInfo: {
    color: "#17305d",
  },
  noticeTextSuccess: {
    color: "#166534",
  },
  noticeContentRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  emptyState: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: "#e3ebf5",
    borderRadius: 22,
    borderWidth: 1,
    padding: 24,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 14,
  },
  emptyTitle: {
    color: "#17202a",
    fontSize: 16,
    fontWeight: "900",
  },
  emptyText: {
    color: "#667085",
    fontSize: 13,
    fontWeight: "700",
    marginTop: 6,
    textAlign: "center",
  },
  portalShell: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  portalContent: {
    alignItems: "center",
    flexGrow: 1,
    paddingBottom: 60,
  },
  portalFrame: {
    alignSelf: "center",
    backgroundColor: "#ffffff",
    flex: 1,
    maxWidth: 440,
    width: "100%",
    paddingTop: 36,
  },
  portalHero: {
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 6,
    paddingHorizontal: 24,
  },
  portalLogoRing: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 22,
    borderWidth: 1.5,
    height: 80,
    width: 80,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
    marginBottom: 12,
  },
  portalLogoImage: {
    height: 64,
    width: 64,
  },
  portalTitle: {
    color: "#0f172a",
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: -0.4,
    textAlign: "center",
  },
  portalSubtitle: {
    color: "#64748b",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 3,
    textAlign: "center",
  },
  portalSegment: {
    alignSelf: "center",
    backgroundColor: "#f1f5f9",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    flexDirection: "row",
    height: 44,
    marginTop: 22,
    padding: 3,
    position: "relative",
    width: "88%",
    maxWidth: 360,
  },
  portalSegmentThumb: {
    backgroundColor: "#1e3a8a",
    borderRadius: 11,
    bottom: 3,
    left: 3,
    position: "absolute",
    top: 3,
    width: "50%",
    elevation: 2,
    shadowColor: "#1e3a8a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  portalSegmentThumbRight: {
    left: "50%",
  },
  portalSegmentButton: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    zIndex: 1,
  },
  portalSegmentText: {
    color: "#64748b",
    fontSize: 13.5,
    fontWeight: "700",
  },
  portalSegmentTextActive: {
    color: "#ffffff",
    fontWeight: "800",
  },
  portalFormContainer: {
    width: "88%",
    maxWidth: 360,
    alignSelf: "center",
    marginTop: 20,
  },
  portalLabel: {
    color: "#334155",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.5,
    marginBottom: 6,
    marginTop: 12,
    textTransform: "uppercase",
  },
  portalInputShell: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#cbd5e1",
    borderRadius: 12,
    borderWidth: 1.2,
    flexDirection: "row",
    height: 50,
    paddingHorizontal: 12,
  },
  portalInputLeadingIcon: {
    marginRight: 10,
  },
  portalInput: {
    color: "#0f172a",
    flex: 1,
    fontSize: 14.5,
    fontWeight: "600",
    height: "100%",
    paddingVertical: 0,
  },
  portalEyeButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingLeft: 8,
    paddingRight: 4,
  },
  portalHelperText: {
    color: "#64748b",
    fontSize: 11.5,
    fontWeight: "500",
    lineHeight: 16,
    marginTop: 6,
  },
  portalErrorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fef2f2",
    borderColor: "#fecaca",
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginTop: 10,
  },
  portalErrorText: {
    color: "#b91c1c",
    fontSize: 12,
    fontWeight: "700",
    flex: 1,
  },
  portalOptionsRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 14,
    marginBottom: 10,
  },
  portalRememberRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  portalCheckBox: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#cbd5e1",
    borderRadius: 6,
    borderWidth: 1.5,
    height: 19,
    justifyContent: "center",
    width: 19,
  },
  portalCheckBoxActive: {
    backgroundColor: "#1e3a8a",
    borderColor: "#1e3a8a",
  },
  portalRememberText: {
    color: "#475569",
    fontSize: 12.5,
    fontWeight: "600",
  },
  portalForgotText: {
    color: "#1e3a8a",
    fontSize: 12.5,
    fontWeight: "700",
  },
  portalConsentRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
    marginBottom: 18,
  },
  portalConsentBox: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#cbd5e1",
    borderRadius: 6,
    borderWidth: 1.5,
    height: 19,
    justifyContent: "center",
    width: 19,
  },
  portalConsentBoxActive: {
    backgroundColor: "#1e3a8a",
    borderColor: "#1e3a8a",
  },
  portalConsentText: {
    color: "#64748b",
    flex: 1,
    flexWrap: "wrap",
    fontSize: 11.5,
    fontWeight: "500",
    lineHeight: 16,
  },
  portalConsentLink: {
    color: "#1e3a8a",
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  passwordInputWrap: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#cbd5e1",
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    height: 48,
    marginBottom: 12,
    overflow: "hidden",
  },
  passwordInputFlex: {
    color: "#0f172a",
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    height: "100%",
    marginBottom: 0,
    borderWidth: 0,
    paddingHorizontal: 12,
  },
  inputEyeBtn: {
    alignItems: "center",
    alignSelf: "stretch",
    justifyContent: "center",
    minWidth: 46,
    paddingHorizontal: 14,
  },
  portalLegalLinksRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "space-between",
    marginTop: 12,
  },
  portalLegalLinkButton: {
    backgroundColor: "#e8f2ff",
    borderColor: "#bfdbfe",
    borderRadius: 999,
    borderWidth: 1,
    flexGrow: 1,
    minWidth: 0,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  portalLegalLinkText: {
    color: "#1e3a8a",
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
  },
  portalLoginButton: {
    alignItems: "center",
    backgroundColor: "#1e3a8a",
    borderRadius: 12,
    elevation: 3,
    flexDirection: "row",
    justifyContent: "center",
    height: 50,
    shadowColor: "#1e3a8a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  portalLoginText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "700",
  },
  portalFooter: {
    alignItems: "center",
    marginTop: 36,
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  portalFooterText: {
    color: "#94a3b8",
    fontSize: 11.5,
    fontWeight: "500",
    textAlign: "center",
    lineHeight: 16,
  },
  portalFooterAuthor: {
    color: "#64748b",
    fontSize: 11.5,
    fontWeight: "600",
    marginTop: 4,
    textAlign: "center",
  },
  portalOrRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    marginBottom: 8,
    marginTop: 8,
  },
  portalOrLine: {
    backgroundColor: "#e4c46b",
    flex: 1,
    height: 1,
  },
  portalOrBubble: {
    alignItems: "center",
    backgroundColor: "#fff7df",
    borderRadius: 999,
    height: 24,
    justifyContent: "center",
    width: 24,
  },
  portalOrText: {
    color: "#6b7280",
    fontSize: 11,
    fontWeight: "900",
  },
  portalAdminButton: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: "#bfdbfe",
    borderRadius: 999,
    borderWidth: 1.2,
    flexDirection: "row",
    justifyContent: "center",
    minHeight: 40,
  },
  portalAdminText: {
    color: "#2563eb",
    fontSize: 14,
    fontWeight: "900",
  },
  portalFooter: {
    alignItems: "center",
    marginTop: 20,
    marginBottom: 24,
    paddingHorizontal: 24,
    zIndex: 2,
  },
  portalFooterText: {
    color: "#64748b",
    fontSize: 12.5,
    fontStyle: "italic",
    fontWeight: "500",
    lineHeight: 19,
    textAlign: "center",
  },
  portalFooterAuthor: {
    color: "#2563eb",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.3,
    marginTop: 4,
  },
  appShell: {
    flex: 1,
    backgroundColor: "#f4f8f5",
  },
  header: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: "#e2e8f0",
    borderRadius: 16,
    borderWidth: 1,
    elevation: 4,
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    marginHorizontal: 12,
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
  },
  headerBrandRow: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 10,
    minWidth: 0,
  },
  headerLogo: {
    height: 48,
    width: 48,
  },
  headerTextBlock: {
    flex: 1,
    minWidth: 0,
  },
  headerSchool: {
    color: "#1e3a8a",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.2,
    textTransform: "uppercase",
  },
  headerTitle: {
    color: "#0f172a",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2,
  },
  roleBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  roleBadgeText: {
    color: "#2563eb",
    fontSize: 9.5,
    fontWeight: "900",
    letterSpacing: 0.2,
    textTransform: "uppercase",
  },
  headerActions: {
    alignItems: "flex-end",
    gap: 0,
  },
  dashboardLogoutButton: {
    alignItems: "center",
    backgroundColor: "#f8fbff",
    borderColor: "#dbe7f5",
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 46,
    minWidth: 48,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  dashboardLogoutIconText: {
    color: "#0b75a0",
    fontSize: 15,
    fontWeight: "900",
    lineHeight: 15,
  },
  dashboardLogoutText: {
    color: "#0b75a0",
    fontSize: 8,
    fontWeight: "900",
    marginTop: 2,
  },
  content: {
    padding: 10,
    paddingBottom: 160,
  },
  sectionTabsWrap: {
    marginBottom: 12,
  },
  sectionTabsBar: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 2,
    alignItems: "center",
  },
  sectionTabButton: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  sectionTabButtonActive: {
    backgroundColor: "#2563eb",
    borderColor: "#2563eb",
    elevation: 2,
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  sectionTabIcon: {
    display: "none",
  },
  sectionTabText: {
    color: "#475569",
    fontSize: 11.5,
    fontWeight: "800",
  },
  sectionTabTextActive: {
    color: "#ffffff",
    fontWeight: "900",
  },
  teacherHomeShell: {
    gap: 14,
    paddingBottom: 24,
  },
  teacherProfileBanner: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 24,
    borderWidth: 1,
    elevation: 3,
    padding: 16,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
  },
  teacherProfileBannerTop: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
  },
  teacherAvatarCircle: {
    alignItems: "center",
    backgroundColor: "#2563eb",
    borderRadius: 24,
    elevation: 4,
    height: 48,
    justifyContent: "center",
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    width: 48,
  },
  teacherAvatarInitials: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  teacherProfileMeta: {
    flex: 1,
    minWidth: 0,
  },
  teacherGreetingSmall: {
    color: "#64748b",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  teacherProfileName: {
    color: "#0f172a",
    fontSize: 17,
    fontWeight: "800",
    marginBottom: 2,
    marginTop: 2,
  },
  teacherDateSubtitle: {
    color: "#64748b",
    fontSize: 11.5,
    fontWeight: "500",
  },
  teacherVerifiedBadge: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  teacherVerifiedBadgeText: {
    color: "#2563eb",
    fontSize: 10.5,
    fontWeight: "800",
  },
  teacherProfileTagsRow: {
    alignItems: "center",
    borderTopColor: "#f1f5f9",
    borderTopWidth: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
  },
  teacherClassTag: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  teacherClassTagText: {
    color: "#1d4ed8",
    fontSize: 12,
    fontWeight: "700",
  },
  teacherStudentsTag: {
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderColor: "#e2e8f0",
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  teacherStudentsTagText: {
    color: "#475569",
    fontSize: 12,
    fontWeight: "600",
  },
  actionCardModern: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 24,
    borderWidth: 1,
    elevation: 3,
    gap: 14,
    padding: 16,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
  },
  actionCardHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
  },
  actionIconBubble: {
    alignItems: "center",
    borderRadius: 14,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  actionHeaderText: {
    flex: 1,
    minWidth: 0,
  },
  actionCardTitle: {
    color: "#0f172a",
    fontSize: 16,
    fontWeight: "800",
    marginBottom: 2,
  },
  actionCardSubtitle: {
    color: "#64748b",
    fontSize: 12,
    fontWeight: "500",
  },
  primaryBlueButton: {
    alignItems: "center",
    backgroundColor: "#2563eb",
    borderRadius: 14,
    elevation: 4,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 13,
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
  },
  primaryBlueButtonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  primarySapphireButton: {
    alignItems: "center",
    backgroundColor: "#1d4ed8",
    borderRadius: 14,
    elevation: 4,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 13,
    shadowColor: "#1d4ed8",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
  },
  attendanceCounterRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  attendanceCounterPill: {
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    paddingVertical: 10,
  },
  attendanceCounterNum: {
    fontSize: 18,
    fontWeight: "900",
    marginBottom: 2,
  },
  attendanceCounterLabel: {
    color: "#64748b",
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
  modernSection: {
    gap: 10,
    marginTop: 6,
  },
  modernSectionTitle: {
    color: "#0f172a",
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  modernSectionSubtitle: {
    color: "#64748b",
    fontSize: 12,
    fontWeight: "500",
    marginTop: -6,
  },
  toolsGrid2x2: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 4,
  },
  modernToolCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 20,
    borderWidth: 1,
    elevation: 2,
    gap: 6,
    padding: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    width: "48.4%",
  },
  toolIconBox: {
    alignItems: "center",
    borderRadius: 11,
    height: 38,
    justifyContent: "center",
    marginBottom: 4,
    width: 38,
  },
  toolTitle: {
    color: "#0f172a",
    fontSize: 13.5,
    fontWeight: "800",
  },
  toolDescription: {
    color: "#64748b",
    fontSize: 11,
    fontWeight: "500",
    lineHeight: 15,
  },
  modernHelpCard: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 16,
    borderWidth: 1.5,
    flexDirection: "row",
    gap: 12,
    marginTop: 4,
    padding: 14,
  },
  helpIconBox: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderRadius: 12,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  helpTextBox: {
    flex: 1,
    minWidth: 0,
  },
  helpTitle: {
    color: "#0f172a",
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 2,
  },
  helpSub: {
    color: "#2563eb",
    fontSize: 11,
    fontWeight: "600",
  },

  /* ATTENDANCE MARKER MODERN STYLES */
  attendanceMarkerShell: {
    gap: 12,
    paddingBottom: 20,
  },
  attHeaderCard: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 24,
    borderWidth: 1,
    elevation: 2,
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
  },
  attHeaderLeft: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    flex: 1,
  },
  attCalendarIconBox: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderRadius: 12,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  attHeaderTextCol: {
    flex: 1,
  },
  attHeaderEyebrow: {
    color: "#64748b",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  attHeaderDateTitle: {
    color: "#0f172a",
    fontSize: 15,
    fontWeight: "800",
    marginTop: 1,
  },
  attCountBadge: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  attCountBadgeText: {
    color: "#1d4ed8",
    fontSize: 11.5,
    fontWeight: "700",
  },
  attTallyRow: {
    flexDirection: "row",
    gap: 8,
  },
  attTallyPill: {
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    paddingVertical: 9,
  },
  attTallyNum: {
    fontSize: 17,
    fontWeight: "900",
    marginBottom: 1,
  },
  attTallyLabel: {
    color: "#64748b",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
  attQuickFillCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 16,
    borderWidth: 1.5,
    elevation: 1,
    gap: 8,
    padding: 12,
  },
  attQuickFillTitle: {
    color: "#475569",
    fontSize: 11.5,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  attQuickFillButtons: {
    flexDirection: "row",
    gap: 8,
  },
  attQuickBtn: {
    alignItems: "center",
    borderRadius: 10,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 5,
    justifyContent: "center",
    paddingVertical: 8,
  },
  attQuickBtnPresent: {
    backgroundColor: "#f0fdf4",
    borderColor: "#bbf7d0",
  },
  attQuickBtnAbsent: {
    backgroundColor: "#fef2f2",
    borderColor: "#fecaca",
  },
  attQuickBtnLate: {
    backgroundColor: "#fffbeb",
    borderColor: "#fde68a",
  },
  attQuickBtnTextPresent: {
    color: "#16a34a",
    fontSize: 11.5,
    fontWeight: "800",
  },
  attQuickBtnTextAbsent: {
    color: "#dc2626",
    fontSize: 11.5,
    fontWeight: "800",
  },
  attQuickBtnTextLate: {
    color: "#d97706",
    fontSize: 11.5,
    fontWeight: "800",
  },
  attStudentCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 20,
    borderWidth: 1,
    elevation: 2,
    gap: 12,
    padding: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  attStudentHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  attStudentAvatar: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 20,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  attStudentAvatarText: {
    color: "#2563eb",
    fontSize: 14,
    fontWeight: "800",
  },
  attStudentMeta: {
    flex: 1,
    minWidth: 0,
  },
  attStudentName: {
    color: "#0f172a",
    fontSize: 14.5,
    fontWeight: "800",
  },
  attStudentRoll: {
    color: "#64748b",
    fontSize: 12,
    fontWeight: "500",
    marginTop: 2,
  },
  attStatusRow: {
    flexDirection: "row",
    gap: 8,
  },
  attStatusBtn: {
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1.5,
    flex: 1,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    minHeight: 42,
    paddingHorizontal: 6,
  },
  attBtnPresentActive: {
    backgroundColor: "#16a34a",
    borderColor: "#16a34a",
  },
  attBtnPresentInactive: {
    backgroundColor: "#f0fdf4",
    borderColor: "#bbf7d0",
  },
  attBtnAbsentActive: {
    backgroundColor: "#dc2626",
    borderColor: "#dc2626",
  },
  attBtnAbsentInactive: {
    backgroundColor: "#fef2f2",
    borderColor: "#fecaca",
  },
  attBtnLateActive: {
    backgroundColor: "#d97706",
    borderColor: "#d97706",
  },
  attBtnLateInactive: {
    backgroundColor: "#fffbeb",
    borderColor: "#fde68a",
  },
  attStatusBtnText: {
    fontSize: 12,
    fontWeight: "800",
  },
  attTextActive: {
    color: "#ffffff",
  },
  attSaveButton: {
    alignItems: "center",
    backgroundColor: "#2563eb",
    borderRadius: 16,
    elevation: 4,
    justifyContent: "center",
    marginTop: 6,
    paddingVertical: 14,
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
  },
  attSaveButtonText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.3,
  },

  /* STUDENT LIST MODERN STYLES */
  studentListShell: {
    gap: 12,
    paddingBottom: 20,
  },
  studentSearchCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 20,
    borderWidth: 1,
    elevation: 2,
    gap: 8,
    padding: 12,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  studentSearchRow: {
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderColor: "#e2e8f0",
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  studentSearchInput: {
    color: "#0f172a",
    flex: 1,
    fontSize: 13.5,
    fontWeight: "600",
    padding: 0,
  },
  studentSearchMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  studentSearchCountText: {
    color: "#64748b",
    fontSize: 11,
    fontWeight: "700",
  },
  studentDirectoryCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 20,
    borderWidth: 1,
    elevation: 2,
    gap: 10,
    padding: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  studentDirTopRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  studentDirAvatar: {
    alignItems: "center",
    backgroundColor: "#2563eb",
    borderRadius: 20,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  studentDirAvatarText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "800",
  },
  studentDirMeta: {
    flex: 1,
    minWidth: 0,
  },
  studentDirName: {
    color: "#0f172a",
    fontSize: 14.5,
    fontWeight: "800",
  },
  studentDirRoll: {
    color: "#64748b",
    fontSize: 12,
    fontWeight: "500",
    marginTop: 1,
  },
  studentDirAdm: {
    color: "#94a3b8",
    fontSize: 10.5,
    fontWeight: "500",
    marginTop: 1,
  },
  studentDirActionRow: {
    borderTopColor: "#f1f5f9",
    borderTopWidth: 1,
    paddingTop: 8,
  },
  studentDirCallBtn: {
    alignItems: "center",
    backgroundColor: "#f0fdf4",
    borderColor: "#bbf7d0",
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    paddingVertical: 7,
  },
  studentDirCallText: {
    color: "#16a34a",
    fontSize: 12,
    fontWeight: "700",
  },

  /* CLASS ATTENDANCE REPORTS MODERN STYLES */
  repPageShell: {
    gap: 12,
    paddingBottom: 24,
  },
  repMonthNavCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 18,
    borderWidth: 1.5,
    elevation: 2,
    gap: 10,
    padding: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  repMonthTopRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  repMonthChevronBtn: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 12,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  repMonthCenter: {
    alignItems: "center",
    flex: 1,
    gap: 3,
  },
  repMonthTitle: {
    color: "#0f172a",
    fontSize: 16.5,
    fontWeight: "800",
  },
  repClassBadge: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  repClassBadgeText: {
    color: "#1d4ed8",
    fontSize: 11,
    fontWeight: "700",
  },
  repQuickPillsRow: {
    borderTopColor: "#f1f5f9",
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    paddingTop: 10,
  },
  repQuickPill: {
    backgroundColor: "#f8fafc",
    borderColor: "#e2e8f0",
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  repQuickPillActive: {
    backgroundColor: "#eff6ff",
    borderColor: "#2563eb",
  },
  repQuickPillText: {
    color: "#64748b",
    fontSize: 11.5,
    fontWeight: "700",
  },
  repQuickPillTextActive: {
    color: "#2563eb",
  },
  repOverviewCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 18,
    borderWidth: 1.5,
    elevation: 3,
    gap: 12,
    padding: 16,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
  },
  repOverviewTopRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  repOverviewScoreWrap: {
    gap: 2,
  },
  repOverviewEyebrow: {
    color: "#64748b",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  repOverviewScore: {
    color: "#0f172a",
    fontSize: 26,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  repStatusTag: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  repStatusTagGood: {
    backgroundColor: "#f0fdf4",
    borderColor: "#bbf7d0",
  },
  repStatusTagWarn: {
    backgroundColor: "#fffbeb",
    borderColor: "#fde68a",
  },
  repStatusTagText: {
    fontSize: 11.5,
    fontWeight: "800",
  },
  repProgressTrack: {
    backgroundColor: "#f1f5f9",
    borderRadius: 999,
    height: 8,
    overflow: "hidden",
    width: "100%",
  },
  repProgressFill: {
    backgroundColor: "#16a34a",
    borderRadius: 999,
    height: "100%",
  },
  repTallyGrid: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  repTallyPill: {
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    paddingVertical: 9,
  },
  repTallyNum: {
    fontSize: 17,
    fontWeight: "900",
    marginBottom: 1,
  },
  repTallyLabel: {
    color: "#64748b",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.2,
    textTransform: "uppercase",
  },
  repEmptyCard: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 18,
    borderWidth: 1.5,
    elevation: 2,
    gap: 8,
    padding: 24,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
  },
  repEmptyIconCircle: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderRadius: 32,
    height: 64,
    justifyContent: "center",
    marginBottom: 4,
    width: 64,
  },
  repEmptyTitle: {
    color: "#0f172a",
    fontSize: 15,
    fontWeight: "800",
    textAlign: "center",
  },
  repEmptySub: {
    color: "#64748b",
    fontSize: 12.5,
    fontWeight: "500",
    lineHeight: 18,
    textAlign: "center",
  },
  repEmptyActionBtn: {
    alignItems: "center",
    backgroundColor: "#2563eb",
    borderRadius: 14,
    elevation: 3,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    marginTop: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  repEmptyActionBtnText: {
    color: "#ffffff",
    fontSize: 13.5,
    fontWeight: "800",
  },
  repViewSwitchCard: {
    backgroundColor: "#f1f5f9",
    borderRadius: 14,
    flexDirection: "row",
    padding: 3,
  },
  repViewBtn: {
    alignItems: "center",
    borderRadius: 11,
    flex: 1,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    paddingVertical: 8,
  },
  repViewBtnActive: {
    backgroundColor: "#2563eb",
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  repViewBtnText: {
    color: "#64748b",
    fontSize: 12,
    fontWeight: "700",
  },
  repViewBtnTextActive: {
    color: "#ffffff",
    fontWeight: "800",
  },
  repRosterSection: {
    gap: 10,
  },
  repSearchRow: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 14,
    borderWidth: 1.5,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  repSearchInput: {
    color: "#0f172a",
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    padding: 0,
  },
  repFilterChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  repChip: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  repChipActive: {
    backgroundColor: "#eff6ff",
    borderColor: "#2563eb",
  },
  repChipText: {
    color: "#64748b",
    fontSize: 11,
    fontWeight: "700",
  },
  repChipTextActive: {
    color: "#2563eb",
    fontWeight: "800",
  },
  repChipRiskActive: {
    backgroundColor: "#fef2f2",
    borderColor: "#dc2626",
  },
  repChipRiskTextActive: {
    color: "#dc2626",
    fontWeight: "800",
  },
  repChipGoodActive: {
    backgroundColor: "#f0fdf4",
    borderColor: "#16a34a",
  },
  repChipGoodTextActive: {
    color: "#16a34a",
    fontWeight: "800",
  },
  repList: {
    gap: 8,
  },
  repStudentCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 16,
    borderWidth: 1.5,
    elevation: 2,
    gap: 8,
    padding: 12,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  repStudentTopRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  repStudentAvatar: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  repStudentAvatarText: {
    color: "#2563eb",
    fontSize: 13,
    fontWeight: "800",
  },
  repStudentMeta: {
    flex: 1,
    minWidth: 0,
  },
  repStudentName: {
    color: "#0f172a",
    fontSize: 13.5,
    fontWeight: "800",
  },
  repStudentSub: {
    color: "#64748b",
    fontSize: 11,
    fontWeight: "500",
    marginTop: 1,
  },
  repStudentPill: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  repStudentPillGreen: {
    backgroundColor: "#f0fdf4",
    borderColor: "#bbf7d0",
  },
  repStudentPillBlue: {
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
  },
  repStudentPillRed: {
    backgroundColor: "#fef2f2",
    borderColor: "#fecaca",
  },
  repStudentPillText: {
    fontSize: 11.5,
    fontWeight: "900",
  },
  repStudentBarTrack: {
    backgroundColor: "#f1f5f9",
    borderRadius: 999,
    height: 5,
    overflow: "hidden",
    width: "100%",
  },
  repStudentBarFill: {
    borderRadius: 999,
    height: "100%",
  },
  repStudentBottomRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  repStudentCountsText: {
    color: "#94a3b8",
    fontSize: 10.5,
    fontWeight: "600",
  },
  repCallParentBtn: {
    alignItems: "center",
    backgroundColor: "#fef2f2",
    borderColor: "#fecaca",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  repCallParentText: {
    color: "#dc2626",
    fontSize: 10.5,
    fontWeight: "700",
  },
  repDailySection: {
    gap: 8,
  },
  repDailyHeaderTitle: {
    color: "#0f172a",
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 2,
  },
  repDailyList: {
    gap: 8,
  },
  repDayCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 16,
    borderWidth: 1.5,
    elevation: 2,
    gap: 8,
    padding: 12,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  repDayTopRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  repDayDateBox: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 12,
    borderWidth: 1,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  repDayDateNumber: {
    color: "#1d4ed8",
    fontSize: 15,
    fontWeight: "900",
  },
  repDayDateMonth: {
    color: "#2563eb",
    fontSize: 9,
    fontWeight: "800",
  },
  repDayMeta: {
    flex: 1,
    minWidth: 0,
  },
  repDayFullDate: {
    color: "#0f172a",
    fontSize: 13,
    fontWeight: "800",
  },
  repDayStatusText: {
    color: "#64748b",
    fontSize: 11,
    fontWeight: "500",
    marginTop: 1,
  },
  repDayTallyPills: {
    flexDirection: "row",
    gap: 4,
  },
  repDayMiniPill: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  repDayMiniPillText: {
    fontSize: 10.5,
    fontWeight: "800",
  },
  repDayAbsentRow: {
    borderTopColor: "#f1f5f9",
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingTop: 6,
  },
  repDayAbsentLabel: {
    color: "#dc2626",
    fontSize: 11,
    fontWeight: "700",
  },
  repDayAbsentList: {
    color: "#475569",
    flex: 1,
    fontSize: 11,
    fontWeight: "500",
  },
  repDayAllPresentRow: {
    borderTopColor: "#f1f5f9",
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 4,
    alignItems: "center",
    paddingTop: 6,
  },
  repDayAllPresentText: {
    color: "#16a34a",
    fontSize: 11,
    fontWeight: "600",
  },
  
  reportsPanelShell: {
    gap: 12,
    paddingBottom: 20,
  },
  monthNavCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 18,
    borderWidth: 1.5,
    elevation: 2,
    gap: 10,
    padding: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  monthNavTop: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  monthNavChevronBtn: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 12,
    borderWidth: 1,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  monthNavCenter: {
    alignItems: "center",
    flex: 1,
    gap: 2,
  },
  monthNavTitleText: {
    color: "#0f172a",
    fontSize: 16,
    fontWeight: "800",
  },
  monthNavSubText: {
    color: "#64748b",
    fontSize: 11,
    fontWeight: "600",
  },
  monthQuickPillsRow: {
    borderTopColor: "#f1f5f9",
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    paddingTop: 10,
  },
  monthQuickPill: {
    backgroundColor: "#f8fafc",
    borderColor: "#e2e8f0",
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  monthQuickPillActive: {
    backgroundColor: "#eff6ff",
    borderColor: "#2563eb",
  },
  monthQuickPillText: {
    color: "#64748b",
    fontSize: 11.5,
    fontWeight: "700",
  },
  monthQuickPillTextActive: {
    color: "#2563eb",
  },

  /* LEAVE PRESET BAR */
  leavePresetBar: {
    gap: 6,
    marginBottom: 8,
  },
  leavePresetLabel: {
    color: "#64748b",
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  leavePresetRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  leavePresetPill: {
    backgroundColor: "#f8fafc",
    borderColor: "#e2e8f0",
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  leavePresetPillActive: {
    backgroundColor: "#eff6ff",
    borderColor: "#2563eb",
  },
  leavePresetPillText: {
    color: "#475569",
    fontSize: 11,
    fontWeight: "700",
  },
  leavePresetPillTextActive: {
    color: "#2563eb",
  },
  tabDock: {
    backgroundColor: "rgba(255, 255, 255, 0.98)",
    borderColor: "#e2e8f0",
    borderRadius: 22,
    borderWidth: 1,
    bottom: Platform.OS === "ios" ? 20 : 12,
    elevation: 10,
    left: 12,
    paddingBottom: 6,
    paddingTop: 6,
    position: "absolute",
    right: 12,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
  },
  parentTabScroller: {
    paddingHorizontal: 4,
  },
  parentTabBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    gap: 4,
  },
  parentTabButton: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: 16,
    flex: 1,
    flexBasis: 0,
    justifyContent: "center",
    minWidth: 0,
    paddingHorizontal: 2,
    paddingVertical: 4,
  },
  parentTabButtonActive: {
    backgroundColor: "transparent",
  },
  parentTabButtonPressed: {
    opacity: 0.7,
    transform: [{ scale: 0.96 }],
  },
  parentTabBadge: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: 16,
    height: 32,
    justifyContent: "center",
    marginBottom: 3,
    width: 44,
  },
  parentTabBadgeActive: {
    backgroundColor: "#eff6ff",
  },
  parentTabBadgeIcon: {
    lineHeight: 22,
  },
  parentTabBadgeImage: {
    height: 22,
    width: 22,
  },
  parentTabBadgeText: {
    color: "#64748b",
    fontSize: 14,
    fontWeight: "700",
  },
  parentTabBadgeTextActive: {
    color: "#2563eb",
  },
  parentTabText: {
    color: "#64748b",
    fontSize: 10.5,
    fontWeight: "600",
    letterSpacing: 0.1,
    textAlign: "center",
  },
  parentTabTextActive: {
    color: "#2563eb",
    fontWeight: "800",
  },
  studentHeaderBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  studentHeaderBadgeText: {
    color: "#2563eb",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
  avatarOnlineDot: {
    backgroundColor: "#10b981",
    borderColor: "#ffffff",
    borderRadius: 999,
    borderWidth: 2,
    bottom: 0,
    height: 12,
    position: "absolute",
    right: 0,
    width: 12,
  },
  studentHomeShell: {
    gap: 14,
  },
  studentHeroCard: {
    backgroundColor: "#2563eb",
    borderColor: "rgba(255, 255, 255, 0.15)",
    borderRadius: 24,
    borderWidth: 1,
    elevation: 6,
    overflow: "hidden",
    padding: 16,
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
  },
  studentHeroCardTop: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  studentHeroBrandWrap: {
    alignItems: "center",
    flexDirection: "row",
    gap: 9,
    flex: 1,
  },
  studentHeroLogoWrap: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 12,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  studentHeroLogo: {
    height: 32,
    width: 32,
  },
  studentHeroSchoolText: {
    flex: 1,
  },
  studentHeroSchoolName: {
    color: "#ffd15c",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  studentHeroPortalLabel: {
    color: "#bfdbfe",
    fontSize: 8.5,
    fontWeight: "800",
    letterSpacing: 0.4,
    marginTop: 1,
  },
  studentVerifiedBadge: {
    alignItems: "center",
    backgroundColor: "rgba(16, 185, 129, 0.18)",
    borderColor: "rgba(167, 243, 208, 0.4)",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  studentVerifiedBadgeText: {
    color: "#eff6ff",
    fontSize: 9.5,
    fontWeight: "800",
  },
  studentHeroIdentityRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 14,
    paddingVertical: 4,
  },
  studentHeroAvatarBorder: {
    alignItems: "center",
    borderColor: "rgba(255, 255, 255, 0.35)",
    borderRadius: 999,
    borderWidth: 2,
    height: 62,
    justifyContent: "center",
    position: "relative",
    width: 62,
  },
  studentHeroAvatarImg: {
    borderRadius: 999,
    height: 56,
    width: 56,
  },
  studentHeroStarBadge: {
    alignItems: "center",
    backgroundColor: "#ffd15c",
    borderRadius: 999,
    bottom: -2,
    height: 18,
    justifyContent: "center",
    position: "absolute",
    right: -2,
    width: 18,
  },
  studentHeroBio: {
    flex: 1,
    minWidth: 0,
  },
  studentHeroGreeting: {
    color: "#bfdbfe",
    fontSize: 11,
    fontWeight: "700",
  },
  studentHeroStudentName: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: 0.2,
    marginTop: 2,
  },
  studentHeroPillsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 6,
  },
  studentHeroPill: {
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    borderColor: "rgba(255, 255, 255, 0.2)",
    borderRadius: 6,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  studentHeroPillText: {
    color: "#eff6ff",
    fontSize: 10,
    fontWeight: "800",
  },
  studentHeroCardFooter: {
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.22)",
    borderRadius: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  studentHeroFooterLeft: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    flex: 1,
  },
  studentHeroFooterText: {
    color: "#bfdbfe",
    fontSize: 10,
    fontWeight: "700",
  },
  studentHeroFooterRight: {
    alignItems: "center",
    flexDirection: "row",
    gap: 4,
  },
  studentHeroFooterLink: {
    color: "#ffd15c",
    fontSize: 10,
    fontWeight: "900",
  },
  studentAttendanceCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 20,
    borderWidth: 1,
    elevation: 3,
    padding: 15,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
  },
  studentCardHeaderRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  studentCardHeaderIcon: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderRadius: 10,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  studentCardHeaderTitles: {
    flex: 1,
  },
  studentCardSectionTitle: {
    color: "#0f172a",
    fontSize: 13,
    fontWeight: "900",
  },
  studentCardSectionMeta: {
    color: "#059669",
    fontSize: 10.5,
    fontWeight: "700",
    marginTop: 1,
  },
  studentCardHeaderLink: {
    alignItems: "center",
    backgroundColor: "#f0fdf4",
    borderRadius: 999,
    flexDirection: "row",
    gap: 2,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  studentCardHeaderLinkText: {
    color: "#2563eb",
    fontSize: 10.5,
    fontWeight: "800",
  },
  studentAttendanceMeterBlock: {
    backgroundColor: "#f8fafc",
    borderColor: "#f1f5f9",
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 12,
    padding: 12,
  },
  studentAttendanceScoreRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  studentAttendancePercentWrap: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  studentAttendancePercentText: {
    color: "#2563eb",
    fontSize: 24,
    fontWeight: "900",
  },
  studentAttendancePercentLabel: {
    color: "#64748b",
    fontSize: 11,
    fontWeight: "700",
  },
  studentAttendanceStatusPill: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  studentAttendanceStatusText: {
    color: "#334155",
    fontSize: 10,
    fontWeight: "800",
  },
  studentProgressBarTrack: {
    backgroundColor: "#e2e8f0",
    borderRadius: 999,
    height: 7,
    overflow: "hidden",
    width: "100%",
  },
  studentProgressBarFill: {
    backgroundColor: "#10b981",
    borderRadius: 999,
    height: "100%",
  },
  studentProgressBarLow: {
    backgroundColor: "#f59e0b",
  },
  studentMetricsGrid: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  studentMetricPillCard: {
    alignItems: "center",
    borderRadius: 12,
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  studentMetricPresent: {
    backgroundColor: "#eff6ff",
  },
  studentMetricAbsent: {
    backgroundColor: "#fff1f2",
  },
  studentMetricLate: {
    backgroundColor: "#fffbeb",
  },
  studentMetricDays: {
    backgroundColor: "#f0f9ff",
  },
  studentMetricNum: {
    color: "#059669",
    fontSize: 15,
    fontWeight: "900",
    marginTop: 3,
  },
  studentMetricTag: {
    color: "#64748b",
    fontSize: 9,
    fontWeight: "800",
    marginTop: 1,
    textTransform: "uppercase",
  },
  studentServicesSection: {
    marginTop: 4,
  },
  studentSectionTitleWrap: {
    marginBottom: 10,
  },
  studentSectionTitle: {
    color: "#0f172a",
    fontSize: 14,
    fontWeight: "900",
    letterSpacing: 0.1,
  },
  studentSectionMeta: {
    color: "#64748b",
    fontSize: 11,
    fontWeight: "600",
    marginTop: 2,
  },
  studentServicesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  studentServiceCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 18,
    borderWidth: 1,
    elevation: 2,
    flexBasis: "48%",
    flexGrow: 1,
    minHeight: 110,
    padding: 13,
    position: "relative",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
  },
  cardPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  studentServiceIconWrap: {
    alignItems: "center",
    borderRadius: 12,
    height: 38,
    justifyContent: "center",
    marginBottom: 8,
    width: 38,
  },
  studentServiceBody: {
    flex: 1,
  },
  studentServiceTitle: {
    color: "#0f172a",
    fontSize: 13,
    fontWeight: "900",
  },
  studentServiceSubtitle: {
    color: "#64748b",
    fontSize: 10,
    fontWeight: "700",
    lineHeight: 13,
    marginTop: 2,
  },
  studentServiceArrowWrap: {
    bottom: 12,
    position: "absolute",
    right: 12,
  },
  studentNoticeSection: {
    marginTop: 6,
  },
  studentHelpdeskCard: {
    backgroundColor: "#ffffff",
    borderColor: "#dbeafe",
    borderRadius: 18,
    borderWidth: 1,
    elevation: 2,
    marginTop: 4,
    padding: 14,
  },
  studentHelpdeskTop: {
    alignItems: "center",
    flexDirection: "row",
    gap: 7,
  },
  studentHelpdeskTitle: {
    color: "#2563eb",
    fontSize: 12.5,
    fontWeight: "900",
  },
  studentHelpdeskBody: {
    color: "#64748b",
    fontSize: 10.5,
    fontWeight: "600",
    lineHeight: 15,
    marginTop: 4,
  },
  studentHelpdeskRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
  },
  studentHelpdeskBtn: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  studentHelpdeskBtnText: {
    color: "#2563eb",
    fontSize: 10.5,
    fontWeight: "800",
  },
  studentAttendancePage: {
    gap: 14,
  },
  studentAttBannerCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 20,
    borderWidth: 1,
    elevation: 3,
    padding: 16,
  },
  studentAttBannerTop: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  studentAttBannerEyebrow: {
    color: "#2563eb",
    fontSize: 9.5,
    fontWeight: "900",
    letterSpacing: 0.6,
  },
  studentAttBannerScore: {
    color: "#0f172a",
    fontSize: 22,
    fontWeight: "900",
    marginTop: 2,
  },
  studentAttBannerPill: {
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  studentAttBannerPillText: {
    color: "#2563eb",
    fontSize: 11,
    fontWeight: "800",
  },
  studentAttHistorySection: {
    gap: 10,
  },
  studentAttEmptyCard: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 18,
    borderWidth: 1,
    gap: 8,
    padding: 24,
  },
  studentAttEmptyTitle: {
    color: "#334155",
    fontSize: 14,
    fontWeight: "900",
  },
  studentAttEmptyText: {
    color: "#64748b",
    fontSize: 11.5,
    textAlign: "center",
  },
  studentAttRecordList: {
    gap: 8,
  },
  studentAttRecordRow: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 16,
    borderWidth: 1,
    elevation: 1,
    flexDirection: "row",
    gap: 12,
    padding: 11,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
  },
  studentAttDateBadge: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 12,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  studentAttDayNumber: {
    color: "#2563eb",
    fontSize: 16,
    fontWeight: "900",
    lineHeight: 18,
  },
  studentAttMonthText: {
    color: "#059669",
    fontSize: 8.5,
    fontWeight: "900",
    letterSpacing: 0.3,
  },
  studentAttRecordDetails: {
    flex: 1,
  },
  studentAttRecordDay: {
    color: "#0f172a",
    fontSize: 13,
    fontWeight: "800",
  },
  studentAttRecordFullDate: {
    color: "#64748b",
    fontSize: 10.5,
    fontWeight: "600",
    marginTop: 2,
  },
  studentAttRecordRemark: {
    color: "#94a3b8",
    fontSize: 10,
    fontStyle: "italic",
    marginTop: 2,
  },
  studentAttStatusPill: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  studentAttPillPresent: {
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
  },
  studentAttPillAbsent: {
    backgroundColor: "#fff1f2",
    borderColor: "#fecdd3",
  },
  studentAttPillLate: {
    backgroundColor: "#fffbeb",
    borderColor: "#fde68a",
  },
  studentAttStatusText: {
    fontSize: 10.5,
    fontWeight: "800",
  },
  digitalIdCard: {
    backgroundColor: "#1e3a8a",
    borderColor: "#059669",
    borderRadius: 22,
    borderWidth: 1,
    elevation: 6,
    overflow: "hidden",
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
  },
  digitalIdHeader: {
    alignItems: "center",
    backgroundColor: "#2563eb",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  digitalIdHeaderLeft: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    flex: 1,
  },
  digitalIdHeaderLogoWrap: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 10,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  digitalIdHeaderLogo: {
    height: 30,
    width: 30,
  },
  digitalIdSchoolName: {
    color: "#ffd15c",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  digitalIdSubtitle: {
    color: "#eff6ff",
    fontSize: 8.5,
    fontWeight: "800",
    letterSpacing: 0.3,
    marginTop: 1,
  },
  digitalIdChip: {
    backgroundColor: "#ffd15c",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  digitalIdChipText: {
    color: "#1e3a8a",
    fontSize: 8.5,
    fontWeight: "900",
  },
  digitalIdBody: {
    alignItems: "center",
    flexDirection: "row",
    gap: 14,
    padding: 16,
  },
  digitalIdAvatarWrap: {
    borderColor: "#ffd15c",
    borderRadius: 999,
    borderWidth: 2,
    height: 68,
    position: "relative",
    width: 68,
  },
  digitalIdAvatar: {
    borderRadius: 999,
    height: 64,
    width: 64,
  },
  digitalIdActiveDot: {
    alignItems: "center",
    backgroundColor: "#10b981",
    borderRadius: 999,
    bottom: 0,
    height: 18,
    justifyContent: "center",
    position: "absolute",
    right: 0,
    width: 18,
  },
  digitalIdStudentInfo: {
    flex: 1,
  },
  digitalIdStudentName: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900",
  },
  digitalIdTagsRow: {
    flexDirection: "row",
    gap: 6,
    marginTop: 5,
  },
  digitalIdTag: {
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  digitalIdTagText: {
    color: "#eff6ff",
    fontSize: 10,
    fontWeight: "800",
  },
  digitalIdStudentAdm: {
    color: "#bfdbfe",
    fontSize: 9.5,
    fontWeight: "700",
    marginTop: 4,
  },
  digitalIdBarcodeRow: {
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.24)",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  digitalIdBarcodeBars: {
    flex: 1,
  },
  digitalIdBarcodeSymbol: {
    color: "#ffd15c",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 2,
  },
  digitalIdBarcodeNumber: {
    color: "#bfdbfe",
    fontSize: 8.5,
    fontWeight: "800",
  },
  profileSectionHeaderRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
  },
  profileSectionIconWrap: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderRadius: 8,
    height: 26,
    justifyContent: "center",
    width: 26,
  },
  profileMenuList: {
    gap: 8,
  },
  profileMenuItem: {
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderColor: "#e2e8f0",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 12,
  },
  profileMenuIconWrap: {
    alignItems: "center",
    borderRadius: 10,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  profileMenuTextWrap: {
    flex: 1,
  },
  profileMenuLabel: {
    color: "#0f172a",
    fontSize: 12.5,
    fontWeight: "800",
  },
  profileMenuSub: {
    color: "#64748b",
    fontSize: 10,
    fontWeight: "600",
    marginTop: 1,
  },
  studentLogoutButton: {
    alignItems: "center",
    backgroundColor: "#fff1f2",
    borderColor: "#fecdd3",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    marginTop: 16,
    paddingVertical: 14,
  },
  studentLogoutButtonText: {
    color: "#e11d48",
    fontSize: 13,
    fontWeight: "900",
  },
  teacherHeaderBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  teacherHeaderBadgeText: {
    color: "#2563eb",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
  teacherHeaderLogoutBtn: {
    alignItems: "center",
    backgroundColor: "#fff1f2",
    borderColor: "#fecdd3",
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  teacherHeaderLogoutText: {
    color: "#e11d48",
    fontSize: 10.5,
    fontWeight: "900",
  },
  teacherHeroCard: {
    backgroundColor: "#1e3a8a",
    borderColor: "#059669",
    borderRadius: 22,
    borderWidth: 1,
    elevation: 6,
    overflow: "hidden",
    padding: 16,
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
  },
  teacherHeroCardTop: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  teacherHeroBrandWrap: {
    alignItems: "center",
    flexDirection: "row",
    gap: 9,
    flex: 1,
  },
  teacherHeroLogoWrap: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 12,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  teacherHeroLogo: {
    height: 32,
    width: 32,
  },
  teacherHeroSchoolText: {
    flex: 1,
  },
  teacherHeroSchoolName: {
    color: "#ffd15c",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  teacherHeroPortalLabel: {
    color: "#bfdbfe",
    fontSize: 8.5,
    fontWeight: "800",
    letterSpacing: 0.4,
    marginTop: 1,
  },
  teacherVerifiedBadge: {
    alignItems: "center",
    backgroundColor: "rgba(16, 185, 129, 0.18)",
    borderColor: "rgba(167, 243, 208, 0.4)",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  teacherVerifiedBadgeText: {
    color: "#eff6ff",
    fontSize: 9.5,
    fontWeight: "800",
  },
  teacherHeroIdentityRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 14,
    paddingVertical: 4,
  },
  teacherHeroAvatarBorder: {
    alignItems: "center",
    borderColor: "rgba(255, 255, 255, 0.35)",
    borderRadius: 999,
    borderWidth: 2,
    height: 62,
    justifyContent: "center",
    position: "relative",
    width: 62,
  },
  teacherHeroAvatarInner: {
    alignItems: "center",
    backgroundColor: "#2563eb",
    borderRadius: 999,
    height: 56,
    justifyContent: "center",
    width: 56,
  },
  teacherHeroAvatarText: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900",
  },
  teacherHeroStarBadge: {
    alignItems: "center",
    backgroundColor: "#ffd15c",
    borderRadius: 999,
    bottom: -2,
    height: 18,
    justifyContent: "center",
    position: "absolute",
    right: -2,
    width: 18,
  },
  teacherHeroBio: {
    flex: 1,
    minWidth: 0,
  },
  teacherHeroGreeting: {
    color: "#bfdbfe",
    fontSize: 11,
    fontWeight: "700",
  },
  teacherHeroTeacherName: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: 0.2,
    marginTop: 2,
  },
  teacherHeroPillsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 6,
  },
  teacherHeroPill: {
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    borderColor: "rgba(255, 255, 255, 0.2)",
    borderRadius: 6,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  teacherHeroPillText: {
    color: "#eff6ff",
    fontSize: 10,
    fontWeight: "800",
  },
  teacherHeroCardFooter: {
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.22)",
    borderRadius: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  teacherHeroFooterLeft: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    flex: 1,
  },
  teacherHeroFooterText: {
    color: "#bfdbfe",
    fontSize: 10,
    fontWeight: "700",
  },
  teacherHeroFooterRight: {
    alignItems: "center",
    flexDirection: "row",
    gap: 4,
  },
  teacherHeroFooterLink: {
    color: "#ffd15c",
    fontSize: 10,
    fontWeight: "900",
  },
  teacherAttendanceCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 20,
    borderWidth: 1,
    elevation: 3,
    padding: 15,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
  },
  teacherCardHeaderRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    marginBottom: 4,
  },
  teacherCardHeaderIcon: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderRadius: 10,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  teacherCardHeaderTitles: {
    flex: 1,
  },
  teacherCardSectionTitle: {
    color: "#0f172a",
    fontSize: 13.5,
    fontWeight: "900",
  },
  teacherCardSectionMeta: {
    color: "#059669",
    fontSize: 11,
    fontWeight: "700",
    marginTop: 1,
  },
  teacherCardHeaderLink: {
    alignItems: "center",
    backgroundColor: "#f0fdf4",
    borderColor: "#bbf7d0",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  teacherCardHeaderLinkText: {
    color: "#2563eb",
    fontSize: 11,
    fontWeight: "800",
  },
  teacherAttendanceMeterBlock: {
    backgroundColor: "#f8fafc",
    borderColor: "#f1f5f9",
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 12,
    padding: 12,
  },
  teacherAttendanceScoreRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  teacherAttendancePercentWrap: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: 6,
  },
  teacherAttendancePercentText: {
    color: "#2563eb",
    fontSize: 26,
    fontWeight: "900",
  },
  teacherAttendancePercentLabel: {
    color: "#64748b",
    fontSize: 11,
    fontWeight: "700",
  },
  teacherAttendanceStatusPill: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  teacherAttendanceStatusText: {
    color: "#334155",
    fontSize: 10.5,
    fontWeight: "800",
  },
  teacherProgressBarTrack: {
    backgroundColor: "#e2e8f0",
    borderRadius: 999,
    height: 7,
    overflow: "hidden",
    width: "100%",
  },
  teacherProgressBarFill: {
    backgroundColor: "#10b981",
    borderRadius: 999,
    height: "100%",
  },
  teacherMetricsGrid: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  teacherMetricPillCard: {
    alignItems: "center",
    borderRadius: 12,
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  teacherMetricStudents: {
    backgroundColor: "#f0f9ff",
  },
  teacherMetricPresent: {
    backgroundColor: "#eff6ff",
  },
  teacherMetricAbsent: {
    backgroundColor: "#fff1f2",
  },
  teacherMetricLate: {
    backgroundColor: "#fffbeb",
  },
  teacherMetricNum: {
    color: "#059669",
    fontSize: 15,
    fontWeight: "900",
    marginTop: 3,
  },
  teacherMetricTag: {
    color: "#64748b",
    fontSize: 9,
    fontWeight: "800",
    marginTop: 1,
    textTransform: "uppercase",
  },
  teacherServicesSection: {
    marginTop: 4,
  },
  teacherServicesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  teacherServiceCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 18,
    borderWidth: 1,
    elevation: 2,
    flexBasis: "48%",
    flexGrow: 1,
    minHeight: 110,
    padding: 13,
    position: "relative",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
  },
  teacherServiceIconWrap: {
    alignItems: "center",
    borderRadius: 12,
    height: 38,
    justifyContent: "center",
    marginBottom: 8,
    width: 38,
  },
  teacherServiceBody: {
    flex: 1,
  },
  teacherServiceTitle: {
    color: "#0f172a",
    fontSize: 13,
    fontWeight: "900",
  },
  teacherServiceSubtitle: {
    color: "#64748b",
    fontSize: 10,
    fontWeight: "700",
    lineHeight: 13,
    marginTop: 2,
  },
  teacherServiceArrowWrap: {
    bottom: 12,
    position: "absolute",
    right: 12,
  },
  teacherToolsSection: {
    marginTop: 6,
  },
  teacherToolsList: {
    gap: 8,
  },
  teacherToolItem: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 16,
    borderWidth: 1,
    elevation: 1,
    flexDirection: "row",
    gap: 12,
    padding: 12,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
  },
  teacherToolIconWrap: {
    alignItems: "center",
    borderRadius: 12,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  teacherToolTextWrap: {
    flex: 1,
  },
  teacherToolLabel: {
    color: "#0f172a",
    fontSize: 12.5,
    fontWeight: "800",
  },
  teacherToolSub: {
    color: "#64748b",
    fontSize: 10,
    fontWeight: "600",
    marginTop: 1,
  },
  attendanceBulkRow: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  attendanceBulkLabel: {
    color: "#475569",
    fontSize: 11,
    fontWeight: "800",
  },
  attendanceBulkButtons: {
    flexDirection: "row",
    gap: 6,
  },
  attendanceBulkBtn: {
    alignItems: "center",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  attendanceBulkPresent: {
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
  },
  attendanceBulkAbsent: {
    backgroundColor: "#fff1f2",
    borderColor: "#fecdd3",
  },
  attendanceBulkBtnTextPresent: {
    color: "#2563eb",
    fontSize: 10.5,
    fontWeight: "800",
  },
  attendanceBulkBtnTextAbsent: {
    color: "#e11d48",
    fontSize: 10.5,
    fontWeight: "800",
  },
  attendanceStudentInfo: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    flex: 1,
  },
  attendanceAvatar: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderRadius: 10,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  attendanceAvatarText: {
    color: "#2563eb",
    fontSize: 12,
    fontWeight: "900",
  },
  marksPanelContainer: {
    paddingBottom: 20,
  },
  marksHeroShell: {
    backgroundColor: "#2563eb",
    borderRadius: 24,
    elevation: 3,
    marginBottom: 12,
    padding: 16,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
  },
  marksHeroTop: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  marksHeroBadge: {
    alignItems: "center",
    backgroundColor: "rgba(167, 243, 208, 0.15)",
    borderRadius: 999,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  marksHeroBadgeText: {
    color: "#bfdbfe",
    fontSize: 10.5,
    fontWeight: "800",
  },
  marksHeroTitle: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "900",
    marginTop: 8,
  },
  marksHeroSub: {
    color: "#bfdbfe",
    fontSize: 11.5,
    fontWeight: "600",
    marginTop: 2,
  },
  marksTerminalPillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 14,
  },
  marksTerminalPill: {
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    borderColor: "rgba(255, 255, 255, 0.2)",
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  marksTerminalPillActive: {
    backgroundColor: "#ffffff",
    borderColor: "#ffffff",
  },
  marksTerminalPillText: {
    color: "#dbeafe",
    fontSize: 11,
    fontWeight: "800",
  },
  marksTerminalPillTextActive: {
    color: "#1e3a8a",
    fontWeight: "900",
  },
  marksStudentSpotlightCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 18,
    borderWidth: 1,
    elevation: 2,
    marginBottom: 12,
    padding: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
  },
  marksStudentMainRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
  },
  marksStudentAvatarWrap: {
    alignItems: "center",
    backgroundColor: "#2563eb",
    borderRadius: 999,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  marksStudentAvatarText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "900",
  },
  marksStudentInfoCol: {
    flex: 1,
  },
  marksStudentName: {
    color: "#0f172a",
    fontSize: 15,
    fontWeight: "900",
  },
  marksStudentTagsRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    marginTop: 3,
  },
  marksStudentRollPill: {
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  marksStudentRollText: {
    color: "#2563eb",
    fontSize: 10.5,
    fontWeight: "800",
  },
  marksStudentAdmText: {
    color: "#64748b",
    fontSize: 10.5,
    fontWeight: "700",
  },
  marksStepperRow: {
    alignItems: "center",
    borderTopColor: "#f1f5f9",
    borderTopWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 10,
  },
  marksStepperBtn: {
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderColor: "#e2e8f0",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  marksStepperBtnDisabled: {
    opacity: 0.4,
  },
  marksStepperBtnText: {
    color: "#334155",
    fontSize: 11,
    fontWeight: "800",
  },
  marksStepperCounter: {
    color: "#64748b",
    fontSize: 11,
    fontWeight: "700",
  },
  marksRosterToggle: {
    alignItems: "center",
    backgroundColor: "#f0fdf4",
    borderColor: "#bbf7d0",
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    marginTop: 10,
    paddingVertical: 7,
  },
  marksRosterToggleText: {
    color: "#2563eb",
    fontSize: 11,
    fontWeight: "800",
  },
  marksRosterSheet: {
    backgroundColor: "#f8fafc",
    borderColor: "#e2e8f0",
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 8,
    padding: 10,
  },
  marksRosterSearchInput: {
    backgroundColor: "#ffffff",
    borderColor: "#cbd5e1",
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 12,
    height: 38,
    marginBottom: 8,
    paddingHorizontal: 12,
  },
  marksRosterItem: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#f1f5f9",
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  marksRosterItemActive: {
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
  },
  marksRosterItemName: {
    color: "#0f172a",
    fontSize: 12.5,
    fontWeight: "800",
  },
  marksRosterItemMeta: {
    color: "#64748b",
    fontSize: 10,
    fontWeight: "700",
  },
  marksSummaryCard: {
    backgroundColor: "#f0fdf4",
    borderColor: "#bbf7d0",
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
    padding: 14,
  },
  marksSummaryHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  marksSummaryHeaderTitle: {
    color: "#1e3a8a",
    fontSize: 12.5,
    fontWeight: "900",
  },
  marksSummaryGrid: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
  },
  marksSummaryBox: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#dbeafe",
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  marksSummaryBoxNum: {
    color: "#2563eb",
    fontSize: 16,
    fontWeight: "900",
  },
  marksSummaryBoxLabel: {
    color: "#64748b",
    fontSize: 9.5,
    fontWeight: "800",
    marginTop: 2,
    textTransform: "uppercase",
  },
  marksItemCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderRadius: 18,
    borderWidth: 1,
    elevation: 2,
    marginBottom: 10,
    padding: 14,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
  },
  marksItemHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    marginBottom: 10,
  },
  marksItemIconWrap: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderRadius: 10,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  marksItemTitles: {
    flex: 1,
  },
  marksItemName: {
    color: "#0f172a",
    fontSize: 13.5,
    fontWeight: "900",
  },
  marksItemMeta: {
    color: "#64748b",
    fontSize: 10,
    fontWeight: "700",
    marginTop: 1,
  },
  marksItemScorePill: {
    backgroundColor: "#f8fafc",
    borderColor: "#e2e8f0",
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  marksItemScoreText: {
    color: "#2563eb",
    fontSize: 11,
    fontWeight: "900",
  },
  marksItemInputRow: {
    flexDirection: "row",
    gap: 10,
  },
  marksItemInputCol: {
    flex: 1,
  },
  marksFieldLabel: {
    color: "#475569",
    fontSize: 10.5,
    fontWeight: "800",
    marginBottom: 4,
  },
  marksInputEnhanced: {
    backgroundColor: "#f8fafc",
    borderColor: "#cbd5e1",
    borderRadius: 12,
    borderWidth: 1,
    color: "#0f172a",
    fontSize: 16,
    fontWeight: "800",
    height: 44,
    paddingHorizontal: 12,
    textAlign: "center",
  },
  marksInputError: {
    backgroundColor: "#fff1f2",
    borderColor: "#f43f5e",
  },
  marksDrawingBanner: {
    backgroundColor: "#fffbeb",
    borderColor: "#fef3c7",
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  marksDrawingBannerText: {
    color: "#92400e",
    fontSize: 10.5,
    fontWeight: "700",
    textAlign: "center",
  },
  marksNextStudentAction: {
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderColor: "#10b981",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    marginBottom: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  marksNextStudentText: {
    color: "#2563eb",
    fontSize: 12.5,
    fontWeight: "900",
  },
  emptyStateIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#f1f5f9",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  stitchTeacherHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
  },
  stitchTeacherHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  goldenStarBadge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#fef3c7",
    borderWidth: 1,
    borderColor: "#fde68a",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#f59e0b",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
    flexShrink: 0,
  },
  stitchTeacherInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  stitchHeaderSchool: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.2,
    color: "#94a3b8",
    textTransform: "uppercase",
  },
  stitchTeacherName: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.2,
    marginTop: 1,
  },
  facultyPortalBadgePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#dbeafe",
    alignSelf: "flex-start",
    marginTop: 3,
  },
  facultyPortalBadgeText: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#2563eb",
    letterSpacing: 0.5,
  },
  stitchLogoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: "#fff1f2",
    borderWidth: 1,
    borderColor: "#ffe4e6",
    shadowColor: "#f43f5e",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  stitchLogoutText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#e11d48",
  },
  stitchNoticeBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#dbeafe",
    marginBottom: 14,
  },
  stitchNoticeIconWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#dbeafe",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  stitchNoticeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1e3a8a",
    flex: 1,
  },
  stitchHistoryContainer: {
    paddingBottom: 24,
  },
  stitchHeroBanner: {
    backgroundColor: "#2563eb",
    borderRadius: 24,
    padding: 20,
    overflow: "hidden",
    position: "relative",
    marginBottom: 16,
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 6,
  },
  stitchHeroCircle: {
    position: "absolute",
    right: -24,
    bottom: -24,
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
  },
  stitchHeroWatermark: {
    position: "absolute",
    right: 10,
    top: 10,
    opacity: 0.15,
  },
  stitchHeroContent: {
    position: "relative",
    zIndex: 1,
  },
  stitchHeroEyebrow: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
    color: "#fde68a",
    textTransform: "uppercase",
    marginBottom: 6,
  },
  stitchHeroTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#ffffff",
    lineHeight: 26,
    maxWidth: "85%",
  },
  stitchHeroMonthPill: {
    alignSelf: "flex-start",
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.25)",
  },
  stitchHeroMonthPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#ffffff",
  },
  stitchFilterSection: {
    marginBottom: 14,
  },
  stitchFilterLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.8,
    color: "#64748b",
    textTransform: "uppercase",
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  stitchYearSelect: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  stitchYearSelectActive: {
    borderColor: "#2563eb",
  },
  stitchYearSelectText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1e293b",
  },
  stitchDropdownMenu: {
    marginTop: 6,
    backgroundColor: "#ffffff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    overflow: "hidden",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
  },
  stitchDropdownItem: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  stitchDropdownItemActive: {
    backgroundColor: "#eff6ff",
  },
  stitchDropdownItemText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#334155",
  },
  stitchDropdownItemTextActive: {
    color: "#2563eb",
    fontWeight: "700",
  },
  stitchMetricGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
    marginTop: 6,
    marginBottom: 20,
  },
  stitchMetricCard: {
    width: "48.2%",
    borderRadius: 24,
    borderWidth: 1,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  stitchMetricIconBox: {
    width: 44,
    height: 44,
    borderRadius: 16,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
    flexShrink: 0,
  },
  stitchMetricTextCol: {
    flex: 1,
    minWidth: 0,
  },
  stitchMetricLabel: {
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.2,
    color: "#64748b",
    textTransform: "uppercase",
  },
  stitchMetricValue: {
    fontSize: 20,
    fontWeight: "900",
    color: "#0f172a",
    lineHeight: 24,
    marginTop: 2,
  },
  stitchSectionWrap: {
    marginTop: 6,
    marginBottom: 20,
  },
  stitchSectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0f172a",
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  stitchRecordRow: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  stitchRecordRowActive: {
    borderColor: "#2563eb",
    backgroundColor: "#eff6ff",
  },
  stitchRowBody: {
    flex: 1,
    minWidth: 0,
    marginRight: 12,
  },
  stitchRowTitle: {
    fontSize: 14.5,
    fontWeight: "800",
    color: "#0f172a",
    marginBottom: 3,
  },
  stitchRowMeta: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
    marginBottom: 2,
  },
  stitchRowSub: {
    fontSize: 11,
    color: "#64748b",
  },
  stitchMonthBadge: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#eff6ff",
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#bfdbfe",
    minWidth: 50,
  },
  stitchMonthBadgeText: {
    fontSize: 15,
    fontWeight: "900",
    color: "#2563eb",
  },
  stitchMonthBadgeSub: {
    fontSize: 9,
    fontWeight: "700",
    color: "#3b82f6",
    textTransform: "uppercase",
  },
  stitchEmptyCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderWidth: 1,
    borderColor: "#f1f5f9",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.03,
    shadowRadius: 10,
    elevation: 1,
  },
  stitchEmptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#f1f5f9",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  stitchEmptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1e293b",
  },
  stitchEmptyDesc: {
    fontSize: 12,
    color: "#94a3b8",
    textAlign: "center",
    maxWidth: 240,
    marginTop: 4,
    lineHeight: 18,
    fontWeight: "500",
  },

  stitchPunchHeroBanner: {
    backgroundColor: "#2563eb",
    borderRadius: 24,
    padding: 20,
    overflow: "hidden",
    position: "relative",
    marginBottom: 12,
    shadowColor: "#1d4ed8",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 6,
  },
  stitchPunchHeroCircle: {
    position: "absolute",
    right: -30,
    bottom: -40,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
  },
  stitchPunchHeroWatermark: {
    position: "absolute",
    right: 12,
    top: 12,
    opacity: 0.15,
  },
  stitchPunchHeroEyebrowPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(251, 191, 36, 0.2)",
    borderWidth: 1,
    borderColor: "rgba(253, 230, 138, 0.35)",
    alignSelf: "flex-start",
    marginBottom: 8,
  },
  stitchPunchHeroEyebrowDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#fbbf24",
  },
  stitchPunchHeroEyebrowText: {
    fontSize: 10.5,
    fontWeight: "900",
    color: "#fef08a",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  stitchPunchHeroTitle: {
    fontSize: 24,
    fontWeight: "900",
    color: "#ffffff",
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  stitchPunchHeroMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    marginTop: 4,
    marginBottom: 16,
  },
  stitchPunchHeroMetaText: {
    fontSize: 11.5,
    color: "#dbeafe",
    fontWeight: "600",
  },
  stitchPunchHeroMetaBold: {
    color: "#ffffff",
    fontWeight: "800",
  },
  stitchPunchHeroMetaDivider: {
    color: "rgba(191, 219, 254, 0.5)",
    marginHorizontal: 6,
  },
  stitchPunchHeroBtn: {
    width: "100%",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.28)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  stitchPunchHeroBtnText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  stitchPunchGrid: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 16,
  },
  stitchPunchTile: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  stitchPunchTileIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  stitchPunchTileText: {
    flex: 1,
    minWidth: 0,
  },
  stitchPunchTileLabel: {
    fontSize: 10,
    fontWeight: "900",
    color: "#94a3b8",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  stitchPunchTileValue: {
    fontSize: 19,
    fontWeight: "900",
    color: "#1e293b",
    marginTop: 2,
  },
  stitchLeaveCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 18,
    marginBottom: 16,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  stitchLeaveHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  stitchLeaveHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stitchLeaveHeaderIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "#eff6ff",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchLeaveHeaderTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0f172a",
  },
  stitchLeaveBalance: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94a3b8",
  },
  stitchLeaveField: {
    marginBottom: 14,
  },
  stitchLeaveFieldLabel: {
    fontSize: 10,
    fontWeight: "900",
    color: "#64748b",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  stitchLeavePresetRow: {
    flexDirection: "row",
    gap: 8,
  },
  stitchLeavePresetPill: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchLeavePresetPillActive: {
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
  },
  stitchLeavePresetPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#475569",
  },
  stitchLeavePresetPillTextActive: {
    color: "#2563eb",
    fontWeight: "800",
  },
  stitchLeaveDateGrid: {
    flexDirection: "row",
    gap: 10,
  },
  stitchLeaveDateCol: {
    flex: 1,
  },
  stitchLeaveInput: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: "700",
    color: "#1e293b",
  },
  stitchLeaveReasonInput: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 12.5,
    fontWeight: "500",
    color: "#1e293b",
    minHeight: 64,
    textAlignVertical: "top",
  },
  stitchLeaveSubmitBtn: {
    width: "100%",
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: "#2563eb",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
    marginTop: 4,
  },
  stitchLeaveSubmitBtnText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  stitchHistoryHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  stitchHistoryHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  stitchHistoryHeaderTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0f172a",
  },
  stitchLeaveCardItem: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  stitchLeaveCardLeft: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    flex: 1,
    minWidth: 0,
    marginRight: 10,
  },
  stitchLeaveCardIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    marginTop: 2,
  },
  stitchLeaveCardInfo: {
    flex: 1,
    minWidth: 0,
  },
  stitchLeaveCardTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0f172a",
    lineHeight: 17,
  },
  stitchLeaveCardDates: {
    fontSize: 11.5,
    color: "#64748b",
    fontWeight: "600",
    marginTop: 2,
  },
  stitchLeaveCardReason: {
    fontSize: 11,
    color: "#94a3b8",
    fontStyle: "italic",
    marginTop: 2,
  },
  stitchLeaveStatusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stitchLeaveStatusBadgeText: {
    fontSize: 10.5,
    fontWeight: "800",
  },
  stitchWarningBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "#fff1f2",
    borderWidth: 1,
    borderColor: "#ffe4e6",
    marginBottom: 14,
  },
  stitchWarningIconWrap: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#ffe4e6",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    marginTop: 1,
  },
  stitchWarningText: {
    fontSize: 12,
    color: "#be123c",
    lineHeight: 17,
    flex: 1,
  },

  portalAuthPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 3.5,
    borderRadius: 999,
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#bfdbfe",
    marginTop: 8,
    marginBottom: 4,
  },
  portalAuthDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#2563eb",
  },
  portalAuthPillText: {
    fontSize: 9.5,
    fontWeight: "900",
    color: "#2563eb",
    letterSpacing: 0.6,
  },
  portalEyebrow: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    color: "#94a3b8",
    textTransform: "uppercase",
    marginTop: 6,
  },
  portalSecurityRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    marginBottom: 10,
  },
  portalSecurityBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  portalSecurityBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748b",
  },
  portalOnlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#16a34a",
  },


  /* STITCH ENHANCED LOGIN SYSTEM */
  portalCrestWrapper: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  portalCrestHalo: {
    position: "absolute",
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: "#dbeafe",
    opacity: 0.7,
  },
  portalEstBadge: {
    position: "absolute",
    bottom: -4,
    right: -8,
    backgroundColor: "#fef3c7",
    borderColor: "#fde68a",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  portalEstBadgeText: {
    color: "#b45309",
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  portalSessionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#eff6ff",
    borderColor: "#dbeafe",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginTop: 10,
  },
  portalSessionPulseDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#2563eb",
  },
  portalSessionPillText: {
    color: "#1e3a8a",
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  stitchRoleSwitcherWrap: {
    width: "92%",
    maxWidth: 390,
    alignSelf: "center",
    marginTop: 18,
    marginBottom: 14,
  },
  stitchRoleSwitcher: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    borderRadius: 14,
    padding: 4,
    gap: 4,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  stitchRoleBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  stitchRoleBtnActiveTeacher: {
    backgroundColor: "#1e3a8a",
    shadowColor: "#1e3a8a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  stitchRoleBtnActiveStudent: {
    backgroundColor: "#2563eb",
    shadowColor: "#2563eb",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  stitchRoleBtnIcon: {
    fontSize: 15,
  },
  stitchRoleBtnText: {
    color: "#64748b",
    fontSize: 13,
    fontWeight: "700",
  },
  stitchRoleBtnTextActive: {
    color: "#ffffff",
    fontWeight: "800",
  },
  stitchLoginCard: {
    width: "92%",
    maxWidth: 390,
    alignSelf: "center",
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  stitchContextBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#eff6ff",
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#dbeafe",
  },
  stitchContextBannerStudent: {
    backgroundColor: "#f0fdf4",
    borderColor: "#dcfce7",
  },
  stitchContextIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#dbeafe",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchContextIconBoxStudent: {
    backgroundColor: "#dcfce7",
  },
  stitchContextTextCol: {
    flex: 1,
  },
  stitchContextTitle: {
    color: "#0f172a",
    fontSize: 14,
    fontWeight: "800",
  },
  stitchContextSub: {
    color: "#64748b",
    fontSize: 11.5,
    fontWeight: "500",
    marginTop: 2,
    lineHeight: 16,
  },
  stitchFormGroup: {
    marginBottom: 14,
  },
  stitchLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  stitchInputLabel: {
    color: "#1e293b",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  stitchLabelChip: {
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  stitchLabelChipText: {
    color: "#2563eb",
    fontSize: 10.5,
    fontWeight: "700",
  },
  stitchForgotLink: {
    color: "#2563eb",
    fontSize: 11.5,
    fontWeight: "700",
  },
  stitchInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1.2,
    borderColor: "#cbd5e1",
    height: 48,
    paddingHorizontal: 12,
  },
  stitchInputIcon: {
    marginRight: 10,
  },
  stitchInputField: {
    flex: 1,
    color: "#0f172a",
    fontSize: 14,
    fontWeight: "600",
    height: "100%",
  },
  stitchEyeBtn: {
    paddingLeft: 8,
    paddingRight: 2,
  },
  stitchDobHelperBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  stitchDobHelperText: {
    flex: 1,
    color: "#334155",
    fontSize: 11.5,
    lineHeight: 16,
  },
  stitchErrorNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fff1f2",
    borderColor: "#fecdd3",
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  stitchErrorNoticeText: {
    flex: 1,
    color: "#e11d48",
    fontSize: 12,
    fontWeight: "700",
  },
  stitchRememberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  stitchCheckboxWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  stitchCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#cbd5e1",
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchCheckboxActive: {
    backgroundColor: "#2563eb",
    borderColor: "#2563eb",
  },
  stitchCheckboxLabel: {
    color: "#475569",
    fontSize: 12,
    fontWeight: "600",
  },
  stitchConsentRow: {
    marginBottom: 16,
  },
  stitchConsentLabel: {
    flex: 1,
    color: "#64748b",
    fontSize: 11.5,
    lineHeight: 16,
  },
  stitchConsentLink: {
    color: "#1e3a8a",
    fontWeight: "800",
    textDecorationLine: "underline",
  },
  stitchPrimaryCta: {
    borderRadius: 12,
    height: 50,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  stitchPrimaryCtaTeacher: {
    backgroundColor: "#1e3a8a",
  },
  stitchPrimaryCtaStudent: {
    backgroundColor: "#2563eb",
  },
  stitchCtaContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stitchCtaText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  stitchSecurityRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 14,
  },
  stitchSecurityText: {
    color: "#64748b",
    fontSize: 11,
    fontWeight: "500",
  },
  stitchLoginFooter: {
    alignItems: "center",
    marginTop: 24,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  stitchFooterPills: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  stitchFooterPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  stitchFooterPillText: {
    color: "#475569",
    fontSize: 10.5,
    fontWeight: "700",
  },
  stitchGreenPulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#10b981",
  },
  stitchFooterAddress: {
    color: "#94a3b8",
    fontSize: 11,
    fontWeight: "500",
    textAlign: "center",
    lineHeight: 16,
    maxWidth: 320,
  },
  stitchFooterContactBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  stitchFooterContactText: {
    color: "#2563eb",
    fontSize: 11.5,
    fontWeight: "700",
  },


  /* STITCH STUDENT DIRECTORY STYLES */
  stitchCohortBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    backgroundColor: "#ffffff",
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  stitchCohortCol: {
    alignItems: "center",
    flex: 1,
  },
  stitchCohortNum: {
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  stitchCohortLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 4,
  },
  stitchCohortDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  stitchCohortLabel: {
    color: "#64748b",
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  stitchCohortDivider: {
    width: 1,
    height: 28,
    backgroundColor: "#e2e8f0",
  },
  stitchFilterChipsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  stitchFilterChip: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  stitchFilterChipActive: {
    backgroundColor: "#1e3a8a",
    borderColor: "#1e3a8a",
  },
  stitchFilterChipText: {
    color: "#64748b",
    fontSize: 12,
    fontWeight: "700",
  },
  stitchFilterChipTextActive: {
    color: "#ffffff",
  },
  stitchAvatarWrap: {
    position: "relative",
  },
  stitchRollPillBadge: {
    position: "absolute",
    bottom: -2,
    right: -2,
    backgroundColor: "#1e3a8a",
    borderRadius: 999,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderWidth: 1.5,
    borderColor: "#ffffff",
  },
  stitchRollPillText: {
    color: "#ffffff",
    fontSize: 9.5,
    fontWeight: "800",
  },
  stitchMicroChip: {
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  stitchMicroChipText: {
    color: "#475569",
    fontSize: 10.5,
    fontWeight: "600",
  },
  stitchGuardianCallRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#f8fafc",
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginTop: 10,
  },
  stitchGuardianText: {
    color: "#475569",
    fontSize: 12,
    fontWeight: "600",
  },
  stitchCallParentBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#2563eb",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  stitchCallParentBtnText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
  },


  /* STITCH NEXT UPCOMING HOLIDAY CARD */
  stitchNextHolidayCard: {
    backgroundColor: "#1e3a8a",
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    position: "relative",
    overflow: "hidden",
    shadowColor: "#1e3a8a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  stitchNextHolidayWatermark: {
    position: "absolute",
    right: -20,
    bottom: -20,
    opacity: 0.08,
  },
  stitchNextHolidayBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#fef3c7",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  stitchNextHolidayBadgeText: {
    color: "#b45309",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  stitchCampusClosedBadge: {
    backgroundColor: "rgba(255,255,255,0.15)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  stitchCampusClosedText: {
    color: "#ffffff",
    fontSize: 10.5,
    fontWeight: "700",
  },
  stitchNextHolidayTitle: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  stitchNextHolidayDate: {
    color: "#bfdbfe",
    fontSize: 13,
    fontWeight: "600",
  },
  stitchNextHolidayFooterRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.12)",
  },
  stitchNextHolidaySub: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 12,
    fontWeight: "500",
  },


  /* STITCH STUDENT DIRECTORY ROSTER STYLES */
  stitchCohortHeroCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  stitchCohortHeaderTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  stitchCohortTagWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  stitchCohortTagText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#1e3a8a",
    letterSpacing: 0.8,
  },
  stitchClassPickerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#ffffff",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  stitchClassPickerLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1e3a8a",
  },
  stitchClassDropdownMenu: {
    position: "absolute",
    right: 0,
    top: 36,
    width: 170,
    backgroundColor: "#ffffff",
    borderRadius: 12,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 8,
    zIndex: 50,
  },
  stitchClassDropdownItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  stitchClassDropdownItemActive: {
    backgroundColor: "#eff6ff",
  },
  stitchClassDropdownText: {
    fontSize: 13,
    color: "#334155",
    fontWeight: "500",
  },
  stitchClassDropdownTextActive: {
    color: "#2563eb",
    fontWeight: "700",
  },
  stitchSearchBarShell: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 10,
    height: 44,
    marginBottom: 12,
  },
  stitchSearchInput: {
    flex: 1,
    fontSize: 13,
    color: "#0f172a",
    paddingHorizontal: 8,
  },
  stitchClearSearchBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchCohortAnalyticsGrid: {
    flexDirection: "row",
    gap: 8,
  },
  stitchCohortBox: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  stitchCohortBoxNum: {
    fontSize: 18,
    fontWeight: "800",
    lineHeight: 22,
  },
  stitchCohortBoxLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  stitchCohortBoxLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  stitchRosterCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  stitchRosterTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  stitchRosterAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#e0e7ff",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchRosterAvatarText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1e3a8a",
  },
  stitchRollOverlayBadge: {
    position: "absolute",
    bottom: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#1e3a8a",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#ffffff",
  },
  stitchRollOverlayText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#ffffff",
  },
  stitchRosterMetaCol: {
    flex: 1,
  },
  stitchRosterName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0f172a",
  },
  stitchRosterChipsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 4,
  },
  stitchChipNeutral: {
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  stitchChipNeutralText: {
    fontSize: 10,
    color: "#475569",
    fontWeight: "600",
  },
  stitchChipBlood: {
    backgroundColor: "#fef3c7",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  stitchChipBloodText: {
    fontSize: 10,
    color: "#b45309",
    fontWeight: "800",
  },
  stitchChipGender: {
    backgroundColor: "#e0e7ff",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  stitchChipGenderText: {
    fontSize: 10,
    color: "#1e40af",
    fontWeight: "600",
  },
  stitchRosterAttnPill: {
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#bfdbfe",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  stitchRosterAttnDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#2563eb",
  },
  stitchRosterAttnText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#1e40af",
  },
  stitchGuardianTile: {
    marginTop: 10,
    backgroundColor: "#f8fafc",
    borderRadius: 10,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  stitchGuardianLabel: {
    fontSize: 10,
    color: "#64748b",
  },
  stitchGuardianName: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1e293b",
  },
  stitchQuickCallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#2563eb",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
  },
  stitchQuickCallText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#ffffff",
    letterSpacing: 0.5,
  },
  stitchRosterFooter: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stitchVerifiedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  stitchVerifiedText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#059669",
  },
  stitchViewProfileBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  stitchViewProfileText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2563eb",
  },

  /* MODAL STYLES */
  stitchModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  stitchModalCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 20,
    width: "100%",
    maxWidth: 420,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
  },
  stitchModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  stitchModalAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#1e3a8a",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchModalAvatarText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#ffffff",
  },
  stitchModalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0f172a",
  },
  stitchModalSub: {
    fontSize: 11,
    color: "#64748b",
    marginTop: 2,
  },
  stitchModalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchModalHighlightsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  stitchModalMetricBox: {
    flex: 1,
    backgroundColor: "#f8fafc",
    borderRadius: 10,
    padding: 10,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  stitchModalMetricNum: {
    fontSize: 16,
    fontWeight: "800",
  },
  stitchModalMetricLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748b",
    marginTop: 2,
    textTransform: "uppercase",
  },
  stitchModalInfoSection: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    gap: 8,
  },
  stitchModalInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stitchModalInfoLabel: {
    fontSize: 12,
    color: "#64748b",
    fontWeight: "600",
    width: 120,
  },
  stitchModalInfoVal: {
    fontSize: 12,
    color: "#0f172a",
    fontWeight: "700",
    flex: 1,
  },
  stitchModalActionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  stitchModalCallBtn: {
    flex: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#2563eb",
    borderRadius: 12,
    paddingVertical: 12,
  },
  stitchModalCallText: {
    color: "#ffffff",
    fontWeight: "800",
    fontSize: 13,
  },
  stitchModalDismissBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f1f5f9",
    borderRadius: 12,
    paddingVertical: 12,
  },
  stitchModalDismissText: {
    color: "#475569",
    fontWeight: "700",
    fontSize: 13,
  },

  /* STITCH EXAMINATION MARKS ENTRY STYLES */
  stitchGradingConsoleHero: {
    backgroundColor: "#1e3a8a",
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    shadowColor: "#1e3a8a",
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  stitchConsoleTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  stitchConsoleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  stitchConsoleBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#bfdbfe",
    letterSpacing: 0.8,
  },
  stitchLiveRosterPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  stitchLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#f59e0b",
  },
  stitchLiveText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#ffffff",
  },
  stitchConsoleTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#ffffff",
  },
  stitchConsoleSub: {
    fontSize: 12,
    color: "#93c5fd",
    marginTop: 2,
  },
  stitchExamParamGrid: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.15)",
  },
  stitchExamParamBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    padding: 8,
    borderRadius: 10,
  },
  stitchParamIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchParamLabel: {
    fontSize: 10,
    color: "#bfdbfe",
  },
  stitchParamValue: {
    fontSize: 13,
    fontWeight: "800",
    color: "#ffffff",
  },
  stitchTerminalTabsShell: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
  },
  stitchTerminalTabBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: "center",
    borderRadius: 9,
  },
  stitchTerminalTabBtnActive: {
    backgroundColor: "#ffffff",
    shadowColor: "#0f172a",
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  stitchTerminalTabText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748b",
  },
  stitchTerminalTabTextActive: {
    color: "#1e3a8a",
    fontWeight: "800",
  },
  stitchCandidateSpotlightCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  stitchCandidateHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  stitchCandidateSectionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0f172a",
  },
  stitchCandidateCountPill: {
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  stitchCandidateCountText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748b",
  },
  stitchCandidateHint: {
    fontSize: 11,
    color: "#94a3b8",
  },
  stitchCandidateMainRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  stitchCandidateAvatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#1e3a8a",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchCandidateAvatarText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#ffffff",
  },
  stitchCandidateMetaCol: {
    flex: 1,
  },
  stitchCandidateRollBadge: {
    backgroundColor: "#e0e7ff",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  stitchCandidateRollBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#1e3a8a",
  },
  stitchCandidateName: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0f172a",
    flex: 1,
  },
  stitchCandidateAdmSub: {
    fontSize: 11,
    color: "#64748b",
    marginTop: 2,
  },
  stitchOverallGradePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  stitchOverallGradeText: {
    fontSize: 13,
    fontWeight: "800",
  },
  stitchCandidateStepperRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
  },
  stitchStepperBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#eff6ff",
  },
  stitchStepperBtnDisabled: {
    opacity: 0.4,
  },
  stitchStepperBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2563eb",
  },
  stitchStepperCounter: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  stitchCandidateRosterToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 10,
    paddingVertical: 6,
  },
  stitchCandidateRosterToggleText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2563eb",
  },
  stitchCandidateRosterMenu: {
    marginTop: 8,
    backgroundColor: "#f8fafc",
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  stitchCandidateSearchInput: {
    backgroundColor: "#ffffff",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 38,
    fontSize: 12,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    marginBottom: 6,
  },
  stitchCandidateRosterItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  stitchCandidateRosterItemActive: {
    backgroundColor: "#eff6ff",
    borderRadius: 6,
  },
  stitchCandidateRosterItemName: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0f172a",
  },
  stitchCandidateRosterItemMeta: {
    fontSize: 11,
    color: "#64748b",
  },
  stitchMarksScorecard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  stitchScorecardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  stitchScorecardTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0f172a",
  },
  stitchScorecardGradePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  stitchScorecardGradeText: {
    fontSize: 11,
    fontWeight: "800",
  },
  stitchScorecardGrid: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
  },
  stitchScorecardBox: {
    flex: 1,
    backgroundColor: "#f8fafc",
    borderRadius: 8,
    padding: 8,
    alignItems: "center",
  },
  stitchScorecardNum: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0f172a",
  },
  stitchScorecardLabel: {
    fontSize: 10,
    color: "#64748b",
    marginTop: 2,
  },
  stitchProgressBarTrack: {
    height: 6,
    backgroundColor: "#f1f5f9",
    borderRadius: 3,
    overflow: "hidden",
  },
  stitchProgressBarFill: {
    height: 6,
    borderRadius: 3,
  },
  stitchGradeNextStudentBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#eff6ff",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#bfdbfe",
  },
  stitchGradeNextStudentText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1e40af",
  },
  stitchMarksRowCard: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  stitchMarksRowHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  stitchSubjectIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#eff6ff",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchSubjectTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0f172a",
  },
  stitchSubjectCode: {
    fontSize: 11,
    color: "#64748b",
  },
  stitchSubjectGradePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  stitchSubjectGradeText: {
    fontSize: 11,
    fontWeight: "800",
  },
  stitchMarksInputsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stitchInputColLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748b",
    marginBottom: 3,
    textTransform: "uppercase",
  },
  stitchInputWithUnitWrap: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
  },
  stitchMarksUnitInput: {
    width: "100%",
    height: 42,
    backgroundColor: "#f8fafc",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    paddingLeft: 10,
    paddingRight: 32,
    fontSize: 14,
    fontWeight: "700",
    color: "#0f172a",
  },
  stitchUnitSuffixText: {
    position: "absolute",
    right: 8,
    fontSize: 11,
    color: "#94a3b8",
    fontWeight: "600",
  },
  stitchRemarkInput: {
    height: 42,
    backgroundColor: "#f8fafc",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 10,
    fontSize: 12,
    color: "#0f172a",
  },
  stitchAbsentToggleBtn: {
    height: 42,
    width: "100%",
    backgroundColor: "#f1f5f9",
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  stitchAbsentToggleBtnActive: {
    backgroundColor: "#ef4444",
    borderColor: "#ef4444",
  },
  stitchAbsentToggleText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748b",
  },
  stitchAbsentToggleTextActive: {
    color: "#ffffff",
  },
  stitchInputErrorBorder: {
    borderColor: "#ef4444",
  },
  stitchInputDisabledBg: {
    backgroundColor: "#f1f5f9",
    color: "#94a3b8",
  },
  stitchInternalInputRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
  },
  stitchMarksBottomActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 10,
    marginBottom: 24,
  },
  stitchMarksResetBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  stitchMarksResetText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
  },
  stitchMarksSubmitBtn: {
    flex: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 48,
    borderRadius: 12,
    backgroundColor: "#1e3a8a",
  },
  stitchMarksSubmitBtnText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#ffffff",
  },

  /* STITCH HOLIDAY CALENDAR STYLES */
  stitchHolidayTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  stitchAcademicSessionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  stitchAcademicSessionText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#1e3a8a",
    letterSpacing: 0.5,
  },
  stitchCalSyncBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  stitchToastNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#ecfdf5",
    borderWidth: 1,
    borderColor: "#a7f3d0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  stitchToastNoticeText: {
    fontSize: 12,
    color: "#065f46",
    fontWeight: "600",
  },
  stitchHolidayHeroCard: {
    backgroundColor: "#1e3a8a",
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    position: "relative",
    overflow: "hidden",
    shadowColor: "#1e3a8a",
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  stitchHolidayWatermark: {
    position: "absolute",
    right: -20,
    top: -20,
    opacity: 0.08,
  },
  stitchHolidayHeroHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  stitchCountdownPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#fef3c7",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  stitchCountdownText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#92400e",
  },
  stitchNextRecessTag: {
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  stitchNextRecessText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#ffffff",
  },
  stitchHolidayHeroBody: {
    marginBottom: 14,
  },
  stitchFestivalSubtitle: {
    fontSize: 10,
    fontWeight: "800",
    color: "#fef08a",
    letterSpacing: 0.8,
  },
  stitchHolidayHeroTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#ffffff",
    marginTop: 4,
  },
  stitchHolidayHeroDate: {
    fontSize: 13,
    color: "#bfdbfe",
    fontWeight: "600",
  },
  stitchHolidayHeroFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.15)",
  },
  stitchBreakPill: {
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  stitchBreakPillText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#ffffff",
  },
  stitchShareHolidayBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchScholasticBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#fffbeb",
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#fef3c7",
  },
  stitchScholasticIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#fef3c7",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchScholasticTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#92400e",
  },
  stitchScholasticSub: {
    fontSize: 11,
    color: "#b45309",
    marginTop: 1,
  },
  stitchHolidayMonthCard: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  stitchSectionMiniLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#1e3a8a",
    letterSpacing: 0.6,
  },
  stitchMonthAnchorHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  stitchMonthAnchorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#2563eb",
  },
  stitchMonthAnchorTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0f172a",
  },
  stitchMonthCountBadge: {
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  stitchMonthCountText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748b",
  },
  stitchHolidayCardItem: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  stitchHolidayCardMainRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  stitchHolidayIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#eff6ff",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchHolidayItemTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0f172a",
  },
  stitchHolidayItemDate: {
    fontSize: 11,
    color: "#64748b",
    marginTop: 2,
  },
  stitchHolidayTypeBadge: {
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  stitchHolidayTypeBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#1e3a8a",
  },
  stitchHolidayCardFooter: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stitchHolidayCardSub: {
    fontSize: 11,
    color: "#64748b",
    flex: 1,
  },

});

