import type { BudgetStatus, Language } from "@/types/models";

export const LANGUAGE_STORAGE_KEY = "budget_buddy_lang_v1";

const en = {
  // Brand & common
  "app.loading": "Loading Budget Buddy…",
  "app.tagline": "Your Friendly Budgeting Companion",
  "app.friendlyBudgeting": "Friendly Budgeting",
  "common.back": "Back",
  "common.next": "Next",
  "common.skip": "Skip",
  "common.cancel": "Cancel",
  "common.save": "Save",
  "common.saveChanges": "Save Changes",
  "common.saved": "Saved!",
  "common.delete": "Delete",
  "common.edit": "Edit",
  "common.close": "Close",
  "common.continue": "Continue",
  "common.confirm": "Confirm",
  "common.confirmed": "Confirmed",
  "common.archive": "Archive",
  "common.archived": "Archived",
  "common.restore": "Restore",
  "common.active": "Active",
  "common.paused": "Paused",
  "common.add": "Add",
  "common.all": "All",
  "common.other": "Other",
  "common.category": "Category",
  "common.paymentMethod": "Payment Method",
  "common.currency": "Currency",
  "common.date": "Date",
  "common.description": "Description",
  "common.notesOptional": "Notes (optional)",
  "common.amount": "Amount",
  "common.income": "Income",
  "common.expense": "Expense",
  "common.expenses": "Expenses",
  "common.spent": "Spent",
  "common.remaining": "Remaining",
  "common.allocated": "Allocated",
  "common.unallocated": "Unallocated",
  "common.planned": "Planned",
  "common.actual": "Actual",
  "common.day": "day",
  "common.gotIt": "Got it",
  "common.tutorial": "Tutorial",
  "common.viewDetails": "View details",
  "common.seeAll": "See all",
  "common.viewAll": "View all",
  "common.manage": "Manage",
  "common.language": "Language",
  "common.review": "Review",

  // Navigation & shell
  "nav.home": "Home",
  "nav.dashboard": "Dashboard",
  "nav.transactions": "Transactions",
  "nav.budget": "Budget",
  "nav.reports": "Reports",
  "nav.alerts": "Alerts",
  "nav.profileSettings": "Profile & Settings",
  "nav.addTransaction": "Add Transaction",
  "nav.lightMode": "Light Mode",
  "nav.darkMode": "Dark Mode",
  "nav.goodMorning": "Good morning,",
  "nav.demoMode": "Demo Mode",
  "nav.guestAccount": "Guest Account",
  "nav.budgetTutorial": "Budget Tutorial",
  "nav.tutorialPointerTitle": "Need a walkthrough?",
  "nav.tutorialPointerBody": "You can open the First-Budget Tutorial here anytime!",
  "nav.openTutorial": "Open Tutorial",

  // Onboarding
  "onb.welcomeDesc":
    "Plan every lempira or dollar with zero-based budgeting, live Budget & Spending Wheels, and an encouraging Health Score.",
  "onb.getStarted": "Get Started",
  "onb.tryDemo": "Try Demo Data (Alex · July 2026)",
  "onb.signIn": "Sign In",
  "onb.footerNote":
    "Local-first guest mode ready immediately · Tailored for Honduras (HNL & USD)",
  "onb.firstTimeTitle": "Hey! Is this your first time using Budget Buddy?",
  "onb.firstTimeDesc":
    "Let us know so we can tailor your welcome experience and show you around if you'd like.",
  "onb.firstTimeYes": "Yes, it's my first time!",
  "onb.firstTimeNo": "No, I've used it before",
  "onb.tutorialAskTitle": "Would you like a quick tutorial to set up your first budget?",
  "onb.tutorialAskDesc":
    "It takes less than a minute and walks you step-by-step through adding income, building your Budget Wheel, and tracking spending.",
  "onb.tutorialAskYes": "Yes, show me the tutorial!",
  "onb.tutorialAskNo": "No thanks, I'll explore on my own",
  "onb.tutorialHintTitle": "No problem at all!",
  "onb.tutorialHintDesc":
    "Whenever you want a refresher, just tap the Tutorial button in the top bar. We'll leave a quick pointer so it's easy to spot.",
  "onb.tutorialHintLabel": "Look for this button anytime inside the app",
  "onb.tutorialHintCta": "Got it, let's continue",
  "onb.slide1Title": "Why Budget?",
  "onb.slide1Message":
    "Most people know how much they earn, but not where their money goes. Budget Buddy helps you stay in control with zero guilt.",
  "onb.slide1Job": "Every unit has a job",
  "onb.slide1Balanced": "Balanced",
  "onb.slide1Needs": "Needs 45%",
  "onb.slide1Goals": "Goals 30%",
  "onb.slide1Fun": "Fun 25%",
  "onb.slide2Title": "Create Your Monthly Budget",
  "onb.slide2Message":
    "Add your income, allocate your budget across categories, and instantly visualize your plan with the Budget Wheel.",
  "onb.slide2TotalIncome": "Total Income",
  "onb.slide3Title": "Track Progress",
  "onb.slide3Message":
    "Compare your planned budget against actual spending, check your Budget Health Score, and stay on pace all month.",
  "onb.slide3Overview": "Monthly Overview",
  "onb.slide3BudgetUsed": "Budget Used",
  "onb.setUpMyBudget": "Set Up My Budget",
  "onb.authCreateAccount": "Create Account",
  "onb.authResetPassword": "Reset Password",
  "onb.authWelcomeBack": "Welcome back!",
  "onb.authSaveJourney": "Save your budgeting journey",
  "onb.authForgotTitle": "Forgot your password?",
  "onb.authSubtitle": "Single-provider sign-in keeps your account simple and secure.",
  "onb.authDisplayName": "Display Name",
  "onb.authEmail": "Email Address",
  "onb.authPassword": "Password",
  "onb.authSendReset": "Send Reset Link",
  "onb.authResetSim":
    "Reset link simulated! In production with Firebase configured, an email will be sent.",
  "onb.authOrContinue": "OR CONTINUE WITH",
  "onb.authForgotLink": "Forgot Password?",
  "onb.authGuestInstead": "Continue as Guest instead →",
  "onb.setupTitle": "Quick Setup",
  "onb.setupSkip": "Skip for now",
  "onb.setupSubtitle": "Optional — you can always customize everything later inside Profile.",
  "onb.setupNameLabel": "What should we call you?",
  "onb.setupBaseCurrency": "Base Currency",
  "onb.setupHnlDesc": "Honduran Lempira",
  "onb.setupUsdDesc": "US Dollar",
  "onb.setupRecurring": "Common Recurring Expenses",
  "onb.setupCustomPlaceholder": "Custom bill (e.g. Gym)",
  "onb.setupStartGuest": "Start Budgeting as Guest",
  "onb.setupOrDemo": "Or explore with Alex's demo data",

  // First-Budget Interactive Spotlight Tour (simple, friendly, jargon-free)
  "tut.headerTitle": "Quick Tour",
  "tut.screenLabel": "Screen: {screen}",
  "tut.stepCounter": "Step {current} of {total}",
  "tut.step1Title": "Your Home Screen",
  "tut.step1Body":
    "Here you always see 3 simple things: how much money came in, how much you spent, and how much you have left for the month.",
  "tut.step2Title": "Add Money In or Out",
  "tut.step2Body":
    "Tap this purple + button anytime you buy something or get paid. You can use Lempiras or Dollars, and even use the built-in calculator.",
  "tut.step3Title": "Plan Your Monthly Budget",
  "tut.step3Body":
    "Here you decide how much money goes to Food, Utilities, Loans, and Savings. Tap Edit Budget to change amounts or New Month Budget to start a new month.",
  "tut.step4Title": "See Every Purchase & Income",
  "tut.step4Body":
    "Every expense and income you add appears here. You can search, filter, or switch to the Calendar to see what you spent on each day.",
  "tut.step5Title": "Simple Visual Charts",
  "tut.step5Body":
    "Reports shows easy charts of where your money goes each month and which payment methods you use most — no complicated math needed.",
  "tut.step6Title": "Add Your Own Categories & Cards",
  "tut.step6Body":
    "Want a category like Pets or School? Tap Categories. Want to add your own bank cards or cash? Tap Payment Methods right here in Profile.",
  "tut.step7Title": "Set Up Monthly Bills & You're Ready!",
  "tut.step7Body":
    "Tap Recurring Expenses for monthly bills like light, water, or internet, and Recurring Income for your salary. You can open this tour anytime from the ? button at the top!",
  "tut.finishTour": "Finish & Go Home",
  "tut.exitTour": "Exit tour",

  // Exchange Rate Modal
  "fx.title": "Monthly Exchange Rate",
  "fx.snapshotTitle": "HNL ↔ USD Snapshot",
  "fx.snapshotDesc":
    "Saved once per month. Past transactions keep their historical rate.",
  "fx.rateLabel": "1 USD equals (HNL)",
  "fx.saveRate": "Save Rate",

  // Transaction Form Modal
  "txm.addTitle": "Add Transaction",
  "txm.editTitle": "Edit Transaction",
  "txm.rateSubtitle": "1 USD = {rate} HNL snapshot",
  "txm.enterAmount": "Enter amount",
  "txm.incomeSource": "Income Source",
  "txm.incomeSourcePlaceholder": "Salary, Freelance Project, Music Gig...",
  "txm.descExpensePlaceholder": "Lunch at Supermarket",
  "txm.descIncomePlaceholder": "Monthly paycheck",
  "txm.notesPlaceholder": "Add any extra details...",
  "txm.addExpenseBtn": "Add Expense",
  "txm.addIncomeBtn": "Add Income",
  "txm.storedIn": "Stored in {currency}",
  "txm.rateLocked": "Historical rate locked",
  "txm.errAmount": "Please enter an amount greater than 0.",
  "txm.errCategory": "Please choose a category.",

  // Dashboard
  "dash.monthlyOverview": "Monthly Overview",
  "dash.noBudget": "No Budget",
  "dash.budgetUsed": "Budget Used",
  "dash.dailySafeToSpend": "Daily Safe-to-Spend",
  "dash.daysProgress": "Day {current}/{total} · {remaining}d left",
  "dash.healthScore": "Budget Health Score",
  "dash.showBreakdown": "View 5-factor breakdown",
  "dash.hideBreakdown": "Hide score breakdown",
  "dash.addExpense": "Add Expense",
  "dash.addIncome": "Add Income",
  "dash.budgetWheel": "Budget Wheel",
  "dash.spendingWheel": "Spending Wheel",
  "dash.plannedSub": "Planned allocation of your income",
  "dash.actualSub": "Actual spending by category",
  "dash.emptyPlanned": "Let's build your first budget in the Budget tab.",
  "dash.emptyActual": "Start tracking your spending to see your breakdown.",
  "dash.recurringCheckIn": "Recurring Bill Check-In",
  "dash.recurringCheckInDesc":
    "Confirm this month's expected amount to boost your Health Score.",
  "dash.expected": "Expected {amount}",
  "dash.alertsTitle": "Alerts",
  "dash.alertsClear":
    "All clear! You're staying smoothly on top of your budget.",
  "dash.approveReallocation": "Approve reallocation",
  "dash.reallocationTip":
    "Tip: Budget Buddy only suggests changes — you always approve reallocations.",
  "dash.recentTransactions": "Recent Transactions",
  "dash.emptyTransactions": "Start tracking your spending.",
  "dash.addFirstTransaction": "Add First Transaction",

  // Transactions page
  "tx.netBalance": "Net Balance",
  "tx.totalSpent": "Total Spent",
  "tx.totalIncome": "Total Income",
  "tx.list": "List",
  "tx.calendar": "Calendar",
  "tx.allTab": "All ({count})",
  "tx.expensesTab": "Expenses ({amount})",
  "tx.incomeTab": "Income ({amount})",
  "tx.searchPlaceholder": "Search expenses, income, notes…",
  "tx.allCategories": "All Categories",
  "tx.allPaymentMethods": "All Payment Methods",
  "tx.emptyTitle": "Start tracking your spending.",
  "tx.emptyDesc":
    "No transactions match this filter yet. Add an expense or income source to see it here.",
  "tx.addIncome": "Add Income",
  "tx.addTransaction": "Add Transaction",
  "tx.itemsCount": "{count} item(s)",
  "tx.net": "Net",
  "tx.noTxDay": "No transactions on this day.",
  "tx.selectDay": "Select a day",
  "tx.selectDayDesc":
    "Click any date on the calendar to inspect its income, expenses, and daily total.",
  "tx.detailsTitle": "Transaction Details",
  "tx.rateSnapshot": "Exchange Rate Snapshot",
  "tx.confirmRecurring": "Confirm Recurring Bill",

  // Budget page
  "bud.title": "{month} Budget",
  "bud.subtitle": "Zero-based planning — every unit of income gets a clear job.",
  "bud.activate": "Activate Budget",
  "bud.newMonth": "New Month Budget",
  "bud.tabWheel": "Budget Wheel",
  "bud.tabEdit": "Edit Budget",
  "bud.tabHistory": "History",
  "bud.savedToast":
    "Budget saved! Your Unallocated balance updated automatically.",
  "bud.emptyTitle": "Let's build your {month} budget.",
  "bud.emptyDesc":
    "Use the 5-step wizard to copy your previous month, review recurring bills, and balance every unit of income.",
  "bud.createMonthly": "Create Monthly Budget",
  "bud.exceededBy": "You exceeded {category} by {amount}",
  "bud.suggestMove": "Would you like to move {amount} from {source}?",
  "bud.moveFunds": "Move Funds",
  "bud.plannedAllocation": "Planned Allocation",
  "bud.categoryProgress": "Category Progress & Weekly Goals",
  "bud.historyHint": "Click the clock icon on any row to view adjustment history.",
  "bud.editAllocations": "Edit Allocations",
  "bud.weeklyGoal": "Weekly goal: {amount}/wk",
  "bud.overBy": "Over by {amount}",
  "bud.completed100": "100% · Plan completed ✓",
  "bud.left": "{amount} left",
  "bud.quickHelpers": "Quick-Allocate Helpers",
  "bud.autofillSavings": "Auto-fill Remaining to Savings",
  "bud.split503020": "50/30/20 Starter Split",
  "bud.distributeEven": "Distribute Evenly",
  "bud.resetPlanned": "Reset to Planned",
  "bud.overAllocated": "Over-allocated",
  "bud.remainingUnallocated": "Remaining (Unallocated)",
  "bud.saveBudget": "Save Budget",
  "bud.mathTip":
    "Tip: You can type math right in any box (e.g. 650 + 890 + 280) or tap the calculator icon.",
  "calc.open": "Calculator",
  "calc.hint": "Type math (e.g. 650 + 890 + 280 or 450 × 4)",
  "calc.apply": "Apply",
  "calc.clear": "Clear",
  "calc.invalid": "Check expression",
  "calc.recurringQuickAdd": "Quick-add recurring bills:",
  "tip.calcButton": "Tap to open the calculator (+, −, ×, ÷)",
  "tip.calcPadDesc": "Add, subtract, multiply, or divide right here",
  "tip.currencyConvert":
    "Tap HNL or USD to switch currency — we convert it automatically using this month's rate.",
  "tip.exchangeRatePill": "Tap to change this month's USD-to-HNL exchange rate.",
  "tip.languagePill": "Switch between English and Spanish anytime.",
  "tip.monthSwitcher": "Move between months to see past or upcoming budgets.",
  "tip.txCategory":
    "Pick where this expense belongs. You can add your own in Profile → Categories.",
  "tip.txPayment":
    "Choose how you paid (Cash, Debit, or Credit) to compare them in Reports.",
  "tip.txDate":
    "The day you spent or received this money. It goes into that month automatically.",
  "tip.txSource":
    "Where this money came from (like Salary or Freelance). Tap a green chip below to fill it fast.",
  "tip.txNotes":
    "Optional short reminder for yourself (store name or what you bought).",
  "tip.safeToSpend":
    "Your remaining money divided by the days left in the month — a simple daily spending guide.",
  "tip.healthScore":
    "A 0–100 score showing how closely you're following your own plan (not how much you earn).",
  "tip.wheelsToggle":
    "Planned shows how you divided your income. Actual shows what you have really spent so far.",
  "tip.quickHelpers":
    "One-tap shortcuts that divide your income automatically so you don't have to calculate each slider by hand.",
  "tip.unallocated":
    "Money you haven't assigned to a category yet. It's still safe in your budget until you give it a job.",
  "tip.weeklyGoals":
    "Your monthly budget split into smaller weekly targets so it's easier to stay on track.",
  "tip.baseCurrency":
    "Your main currency for totals and charts. You can still enter individual items in HNL or USD.",
  "tip.reAmount":
    "Use the calculator if a bill combines charges. You can adjust the real amount whenever the bill arrives.",
  "tip.reDueDay": "The day of the month this bill usually comes due (1 to 31).",
  "tip.riAmount":
    "Paid twice a month? Tap the calculator icon to multiply by 2!",
  "tip.fxInput":
    "Used whenever you enter a transaction in the other currency this month.",
  "bud.viewing": "Viewing",
  "bud.viewMonth": "View Month",
  "bud.historyTitle": "Allocation Adjustment History",
  "bud.noHistory": "No adjustments recorded yet for this category.",
  "bud.wizTitle": "Create Monthly Budget · Step {step} of 5",
  "bud.wizStep1Desc":
    "Choose the month for your new budget and optionally import allocations from your previous month.",
  "bud.wizMonth": "Month",
  "bud.wizYear": "Year",
  "bud.wizCopyPrev": "Copy allocations from previous budget",
  "bud.wizCopyPrevDesc":
    "Brings over your categories and starting amounts so you only tweak what changed.",
  "bud.wizStep2Desc":
    "Select suggested recurring income sources to include in {month}.",
  "bud.wizNoIncome":
    "No recurring income sources configured yet. You can add them anytime in Profile → Recurring Income.",
  "bud.wizStep3Desc":
    "Recurring expenses auto-generate as draft entries so you can confirm actual amounts when bills arrive.",
  "bud.wizNoExpense":
    "No recurring expenses configured yet. Add them in Profile → Recurring Expenses.",
  "bud.wizDueDay": "Due day {day}",
  "bud.wizEstIncome": "Estimated income: {amount}",
  "bud.wizFillSavings": "Fill Savings",
  "bud.wizStep5Note":
    "Any remaining amount is automatically placed in your Unallocated category so your zero-based budget stays balanced.",
  "bud.wizSaveDraft": "Save Draft",

  // Reports page
  "rep.subtitle": "Insights for {month} in {currency}",
  "rep.tabOverview": "Overview",
  "rep.tabCategories": "Categories",
  "rep.tabActual": "Budget vs Actual",
  "rep.tabPayments": "Payment Methods",
  "rep.vsLastMo": "vs last mo",
  "rep.netSaved": "Net Saved",
  "rep.savingsRate": "{pct}% savings rate",
  "rep.spendingOverview": "Spending Overview",
  "rep.weeklySub": "Weekly spending (W1–W5)",
  "rep.monthlySub": "Multi-month comparison",
  "rep.weekly": "Weekly",
  "rep.monthly": "Monthly",
  "rep.topCategory": "Top Category",
  "rep.pctOfSpending": "{pct}% of total spending",
  "rep.noExpensesYet": "No expenses logged yet.",
  "rep.topPaymentMethod": "Top Payment Method",
  "rep.pctOfTotal": "{pct}% of total",
  "rep.largestTx": "Largest Transactions",
  "rep.categoryBreakdown": "Category Breakdown",
  "rep.plannedVsActual": "Planned vs Actual",
  "rep.colCategory": "Category",
  "rep.colWeeklyGoal": "Weekly Goal",
  "rep.colDifference": "Difference",

  // Notifications page
  "ntf.subtitle": "{count} unread · Notifications are retained for 14 days",
  "ntf.markAllRead": "Mark all read",
  "ntf.filterAll": "All",
  "ntf.filterCritical": "Critical",
  "ntf.filterWarning": "Warnings",
  "ntf.filterReminder": "Reminders",
  "ntf.filterInfo": "Info",
  "ntf.emptyTitle": "You're all caught up!",
  "ntf.emptyDesc":
    "No alerts match this filter right now. Budget Buddy will let you know if anything needs your attention.",
  "ntf.markRead": "Mark read",
  "ntf.markUnread": "Mark unread",

  // Profile & subpages
  "prof.subtitle":
    "Manage your account, financial building blocks, exports, and theme.",
  "prof.cloudSync": "Firebase Cloud Sync",
  "prof.localStorage": "Local-First Storage",
  "prof.guestTitle": "You are currently using Budget Buddy as a guest.",
  "prof.guestDesc":
    "Upgrade anytime without losing your budgets, transactions, or achievements.",
  "prof.saveMyData": "Save My Data",
  "prof.catDesc": "Create, edit, archive & restore",
  "prof.pmDesc": "Cash, Debit, Credit (archive only)",
  "prof.recExpDesc": "Auto-generated monthly bills",
  "prof.recIncDesc": "Suggested income sources",
  "prof.achDesc": "{count} unlocked",
  "prof.preferences": "Account Preferences",
  "prof.authLabel": "Auth: {provider}",
  "prof.baseCurrency": "Base Currency",
  "prof.country": "Country",
  "prof.timezone": "Timezone",
  "prof.switchToLight": "Switch to Light Mode",
  "prof.switchToDark": "Switch to Dark Mode",
  "prof.goalsLabel": "Financial Goals (one per line)",
  "prof.savePreferences": "Save Preferences",
  "prof.replayTutorial": "Replay First-Budget Tutorial",
  "prof.exportsTitle": "Data Exports",
  "prof.exportsDesc":
    "Your financial data belongs to you. Export anytime in CSV, Excel, or full JSON backup.",
  "prof.exportCsv": "Export CSV",
  "prof.exportExcel": "Export Excel (.xlsx)",
  "prof.exportJson": "Export JSON Backup",
  "prof.loadDemo": "Load Demo Data (Alex · July 2026)",
  "prof.signOut": "Sign Out",
  "prof.deleteAccount": "Delete Account",
  "prof.upgradeSubtitle": "Convert your Guest Account with 100% data preserved",
  "prof.convertAccount": "Convert Account",
  "prof.deleteSubtitle": "Permanently remove all user data",
  "prof.deleteWarning":
    "This permanently deletes your profile, budgets, transactions, categories, payment methods, recurring items, notifications, and achievements from this device.",
  "prof.deleteGuestConfirm": "Yes, Delete All Data",
  "prof.deleteCodeNotice": "Simulated 6-digit verification code sent to {email}:",
  "prof.deleteCodeExpiry": "Expires in 10 minutes · Max 5 attempts",
  "prof.deleteCodeLabel": "Enter 6-Digit Verification Code",
  "prof.deleteConfirmBtn": "Confirm Deletion",
  "prof.deleteMaxAttempts":
    "Maximum 5 attempts reached. A new verification code has been generated.",
  "prof.deleteWrongCode": "Incorrect code. {left} attempt(s) remaining.",

  // Categories
  "cat.title": "Categories",
  "cat.subtitle":
    "Never deleted — archived categories remain preserved in historical reports.",
  "cat.newBtn": "New Category",
  "cat.editTitle": "Edit Category",
  "cat.archivedHeading": "Archived Categories",
  "cat.nameLabel": "Category Name",
  "cat.namePlaceholder": "Groceries, Pets, Health…",
  "cat.colorLabel": "Color",
  "cat.iconLabel": "Icon",
  "cat.createBtn": "Create Category",

  // Payment methods
  "pm.title": "Payment Methods",
  "pm.subtitle":
    "Never deleted — archived payment methods stay in your historical reports.",
  "pm.addBtn": "Add Method",
  "pm.editTitle": "Edit Payment Method",
  "pm.addTitle": "Add Payment Method",
  "pm.nameLabel": "Name",
  "pm.namePlaceholder": "BAC Debit, Ficohsa Credit, Cash…",
  "pm.typeLabel": "Type",
  "pm.typeCash": "Cash",
  "pm.typeDebit": "Debit Card",
  "pm.typeCredit": "Credit Card",
  "pm.defaultCurrency": "Default Currency",

  // Recurring expenses
  "re.title": "Recurring Expenses",
  "re.subtitle":
    "Auto-generated each month; confirm actual amounts to boost your Health Score.",
  "re.addBtn": "Add Bill",
  "re.generatedHeading": "This Month's Generated Bills",
  "re.emptyTitle": "No recurring bills yet",
  "re.emptyDesc":
    "Add rent, internet, electricity, or subscriptions so Budget Buddy can include them automatically every month.",
  "re.emptyBtn": "Add Recurring Expense",
  "re.editTitle": "Edit Recurring Expense",
  "re.addTitle": "Add Recurring Expense",
  "re.nameLabel": "Bill Name",
  "re.namePlaceholder": "Internet, Electricity, Rent…",
  "re.expectedAmount": "Expected Amount",
  "re.dueDayLabel": "Due Day (1–31)",
  "re.createBtn": "Create Recurring Bill",
  "re.monthlyTotal": "Expected monthly total",
  "re.activeCount": "{active} active · {paused} paused",
  "re.editActual": "Edit actual",
  "re.addToMonth": "Log for {month}",
  "re.loggedThisMonth": "Logged this month",
  "re.actualPromptTitle": "Confirm Actual Bill Amount",
  "re.actualPromptSub": "Adjust if this month's bill was different from expected.",
  "btip.addTx": "Log a new expense or income",
  "btip.prevMonth": "Go to previous month",
  "btip.nextMonth": "Go to next month",
  "btip.themeToggle": "Switch between Light and Dark theme",
  "btip.alerts": "View your budget alerts & notifications",
  "btip.tutorial": "Start the step-by-step guided tour",
  "btip.backProfile": "Return to Profile & Settings",
  "btip.healthBreakdown": "Show or hide the 5 factors behind your score",
  "btip.quickExpense": "Quickly record a new expense",
  "btip.quickIncome": "Quickly record money you received",
  "btip.quickBudget": "Open your monthly budget & categories",
  "btip.quickReports": "View spending charts & monthly reports",
  "btip.wheelPlanned": "View how you planned to divide your income",
  "btip.wheelActual": "View how much you actually spent per category",
  "btip.confirmBill": "Mark this recurring bill as reviewed for this month",
  "btip.editActualBill": "Update the real amount before confirming",
  "btip.approveRealloc": "Move funds to cover this category automatically",
  "btip.viewList": "Show transactions as a grouped list",
  "btip.viewCalendar": "Browse daily totals on a monthly calendar",
  "btip.editTx": "Edit this transaction's amount, category, or date",
  "btip.deleteTx": "Permanently delete this transaction",
  "btip.activateBudget": "Make this your active monthly budget",
  "btip.archiveBudget": "Archive this budget for historical records",
  "btip.newMonthBudget": "Create a budget for another month in 5 easy steps",
  "btip.helperSavings": "Put all remaining unallocated money into Savings",
  "btip.helper503020": "Split income: 50% Needs, 30% Wants, 20% Savings",
  "btip.helperEven": "Spread remaining income evenly across categories",
  "btip.helperReset": "Restore sliders back to your original planned amounts",
  "btip.saveBudget": "Save all budget allocation changes",
  "btip.viewHistory": "View past changes made to this category",
  "btip.markAllRead": "Mark every notification as read",
  "btip.saveProfile": "Save your account preferences and goals",
  "btip.exportCsv": "Download this month's transactions as a CSV spreadsheet",
  "btip.exportExcel": "Download a multi-sheet Excel (.xlsx) workbook",
  "btip.exportJson": "Download a complete JSON backup of all your data",
  "btip.loadDemo": "Load Alex's July 2026 sample data to explore charts",
  "btip.signOut": "Sign out and clear local session cache",
  "btip.deleteAccount": "Permanently delete your account and all data",
  "btip.saveMyData": "Upgrade from Guest to a saved account without losing data",
  "btip.addCategory": "Create a custom budget category with icon & color",
  "btip.editCategory": "Edit category name, icon, or color",
  "btip.archiveCategory": "Hide from new budgets while keeping past reports accurate",
  "btip.restoreCategory": "Make this archived category active again",
  "btip.addPm": "Add a cash wallet, debit card, or credit card",
  "btip.editPm": "Edit payment method details",
  "btip.archivePm": "Hide from new expenses while preserving past reports",
  "btip.restorePm": "Make this archived payment method active again",
  "btip.addRecExp": "Add a monthly bill like rent, light, or internet",
  "btip.addRecInc": "Add a regular income source like salary",
  "btip.toggleActive": "Pause or resume this recurring item for future months",
  "btip.editItem": "Edit details and expected amount",
  "btip.deleteItem": "Remove this recurring template",
  "btip.logBillNow": "Generate this bill into the currently selected month",
  "btip.reportOverview": "See summary, trend line, and largest expenses",
  "btip.reportCategories": "See actual spending grouped by category",
  "btip.reportActual": "Compare planned budgets against actual spending",
  "btip.reportPayments": "Compare spending by Cash, Debit, and Credit",
  "btip.trendWeekly": "Show spending week by week this month",
  "btip.trendMonthly": "Compare income and spending across months",
  "btip.tourPrev": "Go back to the previous tour step",
  "btip.tourNext": "Go to the next tour step",
  "btip.tourFinish": "Close the tour and return to Home",
  "btip.currencyBtn": "Switch transaction currency between HNL and USD",
  "btip.txTypeExpense": "Record money you spent",
  "btip.txTypeIncome": "Record money you received",
  "auth.continueGoogle": "Continue with Google",
  "auth.passwordMin": "Password (min. 6 characters)",
  "auth.resetSent":
    "Password reset email sent! Check your inbox (and spam folder).",
  "auth.working": "Please wait…",
  "auth.localModeHint":
    "Running in Local-First mode. Plug in Firebase keys to enable real cloud sign-in across devices.",
  "auth.legalNote": "By continuing, you agree to our",
  "auth.privacyPolicy": "Privacy Policy",
  "auth.termsOfService": "Terms of Service",
  "auth.and": "and",
  "auth.deleteGoogleBtn": "Verify with Google & Delete",
  "auth.deleteGoogleHint":
    "A Google pop-up will confirm it's really you before permanently erasing your account and data.",
  "auth.deleteEmailHint":
    "Enter your password to confirm it's really you before permanently erasing your account and data.",
  "auth.deletePasswordLabel": "Confirm Your Password",
  "auth.deleteConfirmBtn": "Confirm & Delete Account",
  "auth.deleting": "Deleting…",
  "auth.upgradeWithGoogle": "Save My Data with Google",
  "auth.upgradeOrEmail": "OR SAVE WITH EMAIL & PASSWORD",
  "legal.lastUpdated": "Last updated: December 27, 2026",
  "legal.backHome": "Back to Budget Buddy",

  // Recurring income
  "ri.title": "Recurring Income",
  "ri.subtitle":
    "Suggested automatically whenever you create a new monthly budget.",
  "ri.addBtn": "Add Source",
  "ri.emptyTitle": "No recurring income yet",
  "ri.emptyDesc":
    "Add your salary, retainer, or side income so starting next month's budget takes seconds.",
  "ri.emptyBtn": "Add Recurring Income",
  "ri.perMonth": "/ month",
  "ri.editTitle": "Edit Recurring Income",
  "ri.addTitle": "Add Recurring Income",
  "ri.sourceLabel": "Source Name",
  "ri.sourcePlaceholder": "Salary, Freelance Retainer…",
  "ri.addSourceBtn": "Add Income Source",

  // Achievements
  "ach.title": "Achievements",
  "ach.subtitle":
    "Quiet milestones to celebrate healthy budgeting habits — {unlocked} of {total} unlocked.",
  "ach.unlockedHeading": "Unlocked ({count})",
  "ach.lockedHeading": "Locked ({count})",
  "ach.emptyUnlocked":
    "Keep budgeting and your first milestone will appear here soon!",
  "ach.earned": "Earned {date}",
  "ach.repeatable": "Repeatable monthly",
};

export type TranslationKey = keyof typeof en;

const es: Record<TranslationKey, string> = {
  // Brand & common
  "app.loading": "Cargando Budget Buddy…",
  "app.tagline": "Tu compañero amigable de presupuesto",
  "app.friendlyBudgeting": "Presupuesto Amigable",
  "common.back": "Atrás",
  "common.next": "Siguiente",
  "common.skip": "Omitir",
  "common.cancel": "Cancelar",
  "common.save": "Guardar",
  "common.saveChanges": "Guardar cambios",
  "common.saved": "¡Guardado!",
  "common.delete": "Eliminar",
  "common.edit": "Editar",
  "common.close": "Cerrar",
  "common.continue": "Continuar",
  "common.confirm": "Confirmar",
  "common.confirmed": "Confirmado",
  "common.archive": "Archivar",
  "common.archived": "Archivado",
  "common.restore": "Restaurar",
  "common.active": "Activo",
  "common.paused": "Pausado",
  "common.add": "Agregar",
  "common.all": "Todo",
  "common.other": "Otro",
  "common.category": "Categoría",
  "common.paymentMethod": "Método de pago",
  "common.currency": "Moneda",
  "common.date": "Fecha",
  "common.description": "Descripción",
  "common.notesOptional": "Notas (opcional)",
  "common.amount": "Monto",
  "common.income": "Ingreso",
  "common.expense": "Gasto",
  "common.expenses": "Gastos",
  "common.spent": "Gastado",
  "common.remaining": "Disponible",
  "common.allocated": "Asignado",
  "common.unallocated": "Sin asignar",
  "common.planned": "Planificado",
  "common.actual": "Real",
  "common.day": "día",
  "common.gotIt": "Entendido",
  "common.tutorial": "Tutorial",
  "common.viewDetails": "Ver detalles",
  "common.seeAll": "Ver todo",
  "common.viewAll": "Ver todas",
  "common.manage": "Gestionar",
  "common.language": "Idioma",
  "common.review": "Revisar",

  // Navigation & shell
  "nav.home": "Inicio",
  "nav.dashboard": "Inicio",
  "nav.transactions": "Movimientos",
  "nav.budget": "Presupuesto",
  "nav.reports": "Reportes",
  "nav.alerts": "Alertas",
  "nav.profileSettings": "Perfil y Ajustes",
  "nav.addTransaction": "Agregar movimiento",
  "nav.lightMode": "Modo claro",
  "nav.darkMode": "Modo oscuro",
  "nav.goodMorning": "¡Buenos días,",
  "nav.demoMode": "Modo demo",
  "nav.guestAccount": "Cuenta invitada",
  "nav.budgetTutorial": "Tutorial de presupuesto",
  "nav.tutorialPointerTitle": "¿Quieres una guía rápida?",
  "nav.tutorialPointerBody":
    "¡Puedes abrir el Tutorial del Primer Presupuesto aquí en cualquier momento!",
  "nav.openTutorial": "Ver tutorial",

  // Onboarding
  "onb.welcomeDesc":
    "Organiza cada lempira o dólar con presupuesto base cero, Ruedas de Presupuesto y Gastos, y un Puntaje de Salud motivador.",
  "onb.getStarted": "Comenzar",
  "onb.tryDemo": "Probar con datos demo (Alex · Julio 2026)",
  "onb.signIn": "Iniciar sesión",
  "onb.footerNote":
    "Modo invitado local listo al instante · Pensado para Honduras (HNL y USD)",
  "onb.firstTimeTitle": "¡Hola! ¿Es tu primera vez usando Budget Buddy?",
  "onb.firstTimeDesc":
    "Cuéntanos para adaptar tu bienvenida y mostrarte la app si lo deseas.",
  "onb.firstTimeYes": "¡Sí, es mi primera vez!",
  "onb.firstTimeNo": "No, ya la he usado antes",
  "onb.tutorialAskTitle":
    "¿Te gustaría ver un tutorial rápido para configurar tu primer presupuesto?",
  "onb.tutorialAskDesc":
    "Toma menos de un minuto y te guía paso a paso para agregar ingresos, armar tu Rueda de Presupuesto y registrar gastos.",
  "onb.tutorialAskYes": "¡Sí, quiero ver el tutorial!",
  "onb.tutorialAskNo": "No gracias, exploraré por mi cuenta",
  "onb.tutorialHintTitle": "¡No hay problema!",
  "onb.tutorialHintDesc":
    "Cuando quieras verlo, solo toca el botón Tutorial en la barra superior. Te dejaremos una señal discreta para que sea fácil encontrarlo.",
  "onb.tutorialHintLabel": "Encuentra este botón en cualquier momento dentro de la app",
  "onb.tutorialHintCta": "Entendido, continuar",
  "onb.slide1Title": "¿Por qué hacer un presupuesto?",
  "onb.slide1Message":
    "La mayoría sabe cuánto gana, pero no a dónde se va su dinero. Budget Buddy te ayuda a mantener el control sin culpas.",
  "onb.slide1Job": "Cada lempira tiene un propósito",
  "onb.slide1Balanced": "Balanceado",
  "onb.slide1Needs": "Necesidades 45%",
  "onb.slide1Goals": "Metas 30%",
  "onb.slide1Fun": "Ocio 25%",
  "onb.slide2Title": "Crea tu presupuesto mensual",
  "onb.slide2Message":
    "Agrega tus ingresos, asigna tu dinero por categorías y visualiza tu plan al instante con la Rueda de Presupuesto.",
  "onb.slide2TotalIncome": "Ingreso total",
  "onb.slide3Title": "Sigue tu progreso",
  "onb.slide3Message":
    "Compara tu presupuesto planificado contra tus gastos reales, revisa tu Puntaje de Salud y mantén el ritmo todo el mes.",
  "onb.slide3Overview": "Resumen mensual",
  "onb.slide3BudgetUsed": "Presupuesto usado",
  "onb.setUpMyBudget": "Configurar mi presupuesto",
  "onb.authCreateAccount": "Crear cuenta",
  "onb.authResetPassword": "Restablecer contraseña",
  "onb.authWelcomeBack": "¡Bienvenido de vuelta!",
  "onb.authSaveJourney": "Guarda tu progreso financiero",
  "onb.authForgotTitle": "¿Olvidaste tu contraseña?",
  "onb.authSubtitle":
    "El inicio de sesión con un solo proveedor mantiene tu cuenta simple y segura.",
  "onb.authDisplayName": "Nombre para mostrar",
  "onb.authEmail": "Correo electrónico",
  "onb.authPassword": "Contraseña",
  "onb.authSendReset": "Enviar enlace",
  "onb.authResetSim":
    "¡Enlace simulado! Al conectar Firebase en producción, se enviará un correo real.",
  "onb.authOrContinue": "O CONTINÚA CON",
  "onb.authForgotLink": "¿Olvidaste tu contraseña?",
  "onb.authGuestInstead": "Continuar como invitado →",
  "onb.setupTitle": "Configuración rápida",
  "onb.setupSkip": "Omitir por ahora",
  "onb.setupSubtitle":
    "Opcional — siempre puedes personalizar todo después en tu Perfil.",
  "onb.setupNameLabel": "¿Cómo te gustaría que te llamemos?",
  "onb.setupBaseCurrency": "Moneda base",
  "onb.setupHnlDesc": "Lempira hondureño",
  "onb.setupUsdDesc": "Dólar estadounidense",
  "onb.setupRecurring": "Gastos recurrentes comunes",
  "onb.setupCustomPlaceholder": "Otro gasto fijo (ej. Gimnasio)",
  "onb.setupStartGuest": "Empezar como invitado",
  "onb.setupOrDemo": "O explorar con los datos demo de Alex",

  // Recorrido guiado interactivo (lenguaje sencillo y amigable)
  "tut.headerTitle": "Recorrido rápido",
  "tut.screenLabel": "Pantalla: {screen}",
  "tut.stepCounter": "Paso {current} de {total}",
  "tut.step1Title": "Tu pantalla de inicio",
  "tut.step1Body":
    "Aquí siempre ves 3 cosas fáciles: cuánto dinero entró, cuánto gastaste y cuánto te queda del mes.",
  "tut.step2Title": "Anota dinero que entra o sale",
  "tut.step2Body":
    "Toca este botón morado + cada vez que compres algo o te paguen. Puedes usar Lempiras o Dólares, e incluso usar la calculadora integrada.",
  "tut.step3Title": "Planea tu presupuesto del mes",
  "tut.step3Body":
    "Aquí decides cuánto dinero va para Comida, Servicios, Préstamos y Ahorro. Toca Editar para ajustar montos o Nuevo mes para empezar otro mes.",
  "tut.step4Title": "Mira cada gasto e ingreso",
  "tut.step4Body":
    "Cada gasto e ingreso que anotes aparece aquí. Puedes buscar, filtrar o cambiar al Calendario para ver cuánto gastaste cada día.",
  "tut.step5Title": "Gráficos fáciles de entender",
  "tut.step5Body":
    "En Reportes ves gráficos sencillos de en qué se va tu dinero cada mes y qué métodos de pago usas más, sin cuentas complicadas.",
  "tut.step6Title": "Agrega tus categorías y tarjetas",
  "tut.step6Body":
    "¿Quieres una categoría como Mascotas o Escuela? Toca Categorías. ¿Quieres agregar tus tarjetas o efectivo? Toca Métodos de pago aquí en tu Perfil.",
  "tut.step7Title": "Configura pagos fijos y ¡listo!",
  "tut.step7Body":
    "Toca Gastos recurrentes para pagos fijos como luz, agua o internet, e Ingresos recurrentes para tu salario. ¡Puedes abrir esta guía cuando quieras en el botón ? arriba!",
  "tut.finishTour": "Terminar e ir al inicio",
  "tut.exitTour": "Salir",

  // Exchange Rate Modal
  "fx.title": "Tipo de cambio mensual",
  "fx.snapshotTitle": "Referencia HNL ↔ USD",
  "fx.snapshotDesc":
    "Se guarda una vez al mes. Los movimientos anteriores conservan su tasa histórica.",
  "fx.rateLabel": "1 USD equivale a (HNL)",
  "fx.saveRate": "Guardar tasa",

  // Transaction Form Modal
  "txm.addTitle": "Agregar movimiento",
  "txm.editTitle": "Editar movimiento",
  "txm.rateSubtitle": "1 USD = {rate} HNL referencia",
  "txm.enterAmount": "Ingresa el monto",
  "txm.incomeSource": "Fuente de ingreso",
  "txm.incomeSourcePlaceholder": "Salario, Proyecto freelance, Evento...",
  "txm.descExpensePlaceholder": "Almuerzo en supermercado",
  "txm.descIncomePlaceholder": "Pago mensual",
  "txm.notesPlaceholder": "Agrega detalles adicionales...",
  "txm.addExpenseBtn": "Agregar gasto",
  "txm.addIncomeBtn": "Agregar ingreso",
  "txm.storedIn": "Guardado en {currency}",
  "txm.rateLocked": "Tasa histórica fijada",
  "txm.errAmount": "Por favor ingresa un monto mayor que 0.",
  "txm.errCategory": "Por favor elige una categoría.",

  // Dashboard
  "dash.monthlyOverview": "Resumen mensual",
  "dash.noBudget": "Sin presupuesto",
  "dash.budgetUsed": "Presupuesto usado",
  "dash.dailySafeToSpend": "Disponible hoy",
  "dash.daysProgress": "Día {current}/{total} · {remaining}d restantes",
  "dash.healthScore": "Puntaje de Salud",
  "dash.showBreakdown": "Ver desglose de 5 factores",
  "dash.hideBreakdown": "Ocultar desglose",
  "dash.addExpense": "Agregar gasto",
  "dash.addIncome": "Agregar ingreso",
  "dash.budgetWheel": "Rueda de Presupuesto",
  "dash.spendingWheel": "Rueda de Gastos",
  "dash.plannedSub": "Asignación planificada de tus ingresos",
  "dash.actualSub": "Gasto real por categoría",
  "dash.emptyPlanned": "Creemos tu primer presupuesto en la pestaña Presupuesto.",
  "dash.emptyActual": "Empieza a registrar gastos para ver tu desglose.",
  "dash.recurringCheckIn": "Revisión de pagos fijos",
  "dash.recurringCheckInDesc":
    "Confirma el monto real de este mes para mejorar tu Puntaje de Salud.",
  "dash.expected": "Esperado {amount}",
  "dash.alertsTitle": "Alertas",
  "dash.alertsClear": "¡Todo en orden! Vas excelente con tu presupuesto.",
  "dash.approveReallocation": "Aprobar reasignación",
  "dash.reallocationTip":
    "Consejo: Budget Buddy solo sugiere cambios — tú siempre apruebas las reasignaciones.",
  "dash.recentTransactions": "Movimientos recientes",
  "dash.emptyTransactions": "Empieza a registrar tus gastos.",
  "dash.addFirstTransaction": "Agregar primer movimiento",

  // Transactions page
  "tx.netBalance": "Balance neto",
  "tx.totalSpent": "Total gastado",
  "tx.totalIncome": "Ingresos totales",
  "tx.list": "Lista",
  "tx.calendar": "Calendario",
  "tx.allTab": "Todo ({count})",
  "tx.expensesTab": "Gastos ({amount})",
  "tx.incomeTab": "Ingresos ({amount})",
  "tx.searchPlaceholder": "Buscar gastos, ingresos, notas…",
  "tx.allCategories": "Todas las categorías",
  "tx.allPaymentMethods": "Todos los métodos",
  "tx.emptyTitle": "Empieza a registrar tus gastos.",
  "tx.emptyDesc":
    "Ningún movimiento coincide con este filtro. Agrega un gasto o ingreso para verlo aquí.",
  "tx.addIncome": "Agregar ingreso",
  "tx.addTransaction": "Agregar movimiento",
  "tx.itemsCount": "{count} registro(s)",
  "tx.net": "Neto",
  "tx.noTxDay": "Sin movimientos este día.",
  "tx.selectDay": "Selecciona un día",
  "tx.selectDayDesc":
    "Toca cualquier fecha del calendario para ver sus ingresos, gastos y total del día.",
  "tx.detailsTitle": "Detalles del movimiento",
  "tx.rateSnapshot": "Tasa de cambio aplicada",
  "tx.confirmRecurring": "Confirmar pago recurrente",

  // Budget page
  "bud.title": "Presupuesto de {month}",
  "bud.subtitle":
    "Planificación base cero — cada lempira o dólar tiene un propósito claro.",
  "bud.activate": "Activar presupuesto",
  "bud.newMonth": "Nuevo mes",
  "bud.tabWheel": "Rueda",
  "bud.tabEdit": "Editar",
  "bud.tabHistory": "Historial",
  "bud.savedToast":
    "¡Presupuesto guardado! Tu saldo Sin asignar se actualizó automáticamente.",
  "bud.emptyTitle": "Armemos tu presupuesto de {month}.",
  "bud.emptyDesc":
    "Usa el asistente de 5 pasos para copiar el mes anterior, revisar pagos fijos y balancear tus ingresos.",
  "bud.createMonthly": "Crear presupuesto mensual",
  "bud.exceededBy": "Excediste {category} por {amount}",
  "bud.suggestMove": "¿Quieres mover {amount} desde {source}?",
  "bud.moveFunds": "Mover fondos",
  "bud.plannedAllocation": "Asignación planificada",
  "bud.categoryProgress": "Progreso por categoría y metas semanales",
  "bud.historyHint": "Toca el ícono de reloj en una fila para ver su historial de cambios.",
  "bud.editAllocations": "Editar asignaciones",
  "bud.weeklyGoal": "Meta semanal: {amount}/sem",
  "bud.overBy": "Excedido por {amount}",
  "bud.completed100": "100% · ¡Plan completado! ✓",
  "bud.left": "Quedan {amount}",
  "bud.quickHelpers": "Asistentes rápidos de asignación",
  "bud.autofillSavings": "Enviar restante a Ahorro",
  "bud.split503020": "Regla 50/30/20",
  "bud.distributeEven": "Repartir en partes iguales",
  "bud.resetPlanned": "Volver a lo planificado",
  "bud.overAllocated": "Sobre-asignado",
  "bud.remainingUnallocated": "Restante (Sin asignar)",
  "bud.saveBudget": "Guardar presupuesto",
  "bud.mathTip":
    "Consejo: Puedes escribir sumas en cualquier casilla (ej. 650 + 890 + 280) o tocar la calculadora.",
  "calc.open": "Calculadora",
  "calc.hint": "Escribe operaciones (ej. 650 + 890 + 280 o 450 × 4)",
  "calc.apply": "Aplicar",
  "calc.clear": "Borrar",
  "calc.invalid": "Revisa la operación",
  "calc.recurringQuickAdd": "Sumar pagos fijos:",
  "tip.calcButton": "Toca para abrir la calculadora (+, −, ×, ÷)",
  "tip.calcPadDesc": "Suma, resta, multiplica o divide aquí mismo",
  "tip.currencyConvert":
    "Toca HNL o USD para cambiar de moneda — convertimos automáticamente con la tasa del mes.",
  "tip.exchangeRatePill":
    "Toca para cambiar la tasa de dólar a lempira de este mes.",
  "tip.languagePill": "Cambia entre Español e Inglés en cualquier momento.",
  "tip.monthSwitcher":
    "Muévete entre meses para ver presupuestos pasados o futuros.",
  "tip.txCategory":
    "Elige a qué categoría pertenece. Puedes crear las tuyas en Perfil → Categorías.",
  "tip.txPayment":
    "Elige cómo pagaste (Efectivo, Débito o Crédito) para ver el resumen en Reportes.",
  "tip.txDate":
    "El día que gastaste o recibiste este dinero. Se guarda automáticamente en ese mes.",
  "tip.txSource":
    "De dónde vino este dinero (como Salario o Freelance). Toca una etiqueta verde abajo para llenarlo rápido.",
  "tip.txNotes":
    "Recordatorio corto opcional (nombre de la tienda o qué compraste).",
  "tip.safeToSpend":
    "Tu dinero restante dividido entre los días que faltan del mes — una guía simple para gastar hoy.",
  "tip.healthScore":
    "Un puntaje de 0 a 100 que mide qué tan bien sigues tu propio plan (no cuánto ganas).",
  "tip.wheelsToggle":
    "Planificado muestra cómo dividiste tus ingresos. Real muestra lo que ya gastaste.",
  "tip.quickHelpers":
    "Atajos de un toque que reparten tus ingresos automáticamente para ahorrarte cuentas.",
  "tip.unallocated":
    "Dinero que aún no asignas a ninguna categoría. Sigue seguro en tu presupuesto hasta que decidas dónde usarlo.",
  "tip.weeklyGoals":
    "Tu presupuesto mensual dividido en metas semanales más pequeñas y fáciles de seguir.",
  "tip.baseCurrency":
    "Tu moneda principal para totales y gráficos. Igual puedes registrar movimientos en HNL o USD.",
  "tip.reAmount":
    "Usa la calculadora si un recibo suma varios cobros. Siempre podrás ajustar el monto real cada mes.",
  "tip.reDueDay": "El día del mes en que suele tocar este pago (del 1 al 31).",
  "tip.riAmount":
    "¿Te pagan por quincena? ¡Toca la calculadora para multiplicar por 2!",
  "tip.fxInput":
    "Se usa cada vez que registras un movimiento en la otra moneda durante este mes.",
  "bud.viewing": "Viendo",
  "bud.viewMonth": "Ver mes",
  "bud.historyTitle": "Historial de ajustes",
  "bud.noHistory": "Aún no hay ajustes registrados para esta categoría.",
  "bud.wizTitle": "Crear presupuesto mensual · Paso {step} de 5",
  "bud.wizStep1Desc":
    "Elige el mes para tu nuevo presupuesto e importa opcionalmente las asignaciones del mes anterior.",
  "bud.wizMonth": "Mes",
  "bud.wizYear": "Año",
  "bud.wizCopyPrev": "Copiar asignaciones del presupuesto anterior",
  "bud.wizCopyPrevDesc":
    "Trae tus categorías y montos iniciales para que solo ajustes lo que cambió.",
  "bud.wizStep2Desc":
    "Selecciona los ingresos recurrentes que deseas incluir en {month}.",
  "bud.wizNoIncome":
    "Aún no tienes ingresos recurrentes. Puedes agregarlos en Perfil → Ingresos recurrentes.",
  "bud.wizStep3Desc":
    "Los gastos fijos se generan como borrador para que confirmes el monto real cuando llegue el recibo.",
  "bud.wizNoExpense":
    "Aún no tienes gastos recurrentes. Agrégalos en Perfil → Gastos recurrentes.",
  "bud.wizDueDay": "Vence el día {day}",
  "bud.wizEstIncome": "Ingreso estimado: {amount}",
  "bud.wizFillSavings": "Llenar Ahorro",
  "bud.wizStep5Note":
    "Cualquier monto restante se guarda automáticamente en Sin asignar para mantener balanceado tu presupuesto.",
  "bud.wizSaveDraft": "Guardar borrador",

  // Reports page
  "rep.subtitle": "Análisis de {month} en {currency}",
  "rep.tabOverview": "Resumen",
  "rep.tabCategories": "Categorías",
  "rep.tabActual": "Plan vs Real",
  "rep.tabPayments": "Métodos de pago",
  "rep.vsLastMo": "vs mes ant.",
  "rep.netSaved": "Ahorro neto",
  "rep.savingsRate": "{pct}% tasa de ahorro",
  "rep.spendingOverview": "Panorama de gastos",
  "rep.weeklySub": "Gasto semanal (S1–S5)",
  "rep.monthlySub": "Comparación mensual",
  "rep.weekly": "Semanal",
  "rep.monthly": "Mensual",
  "rep.topCategory": "Categoría principal",
  "rep.pctOfSpending": "{pct}% del gasto total",
  "rep.noExpensesYet": "Aún no hay gastos registrados.",
  "rep.topPaymentMethod": "Método principal",
  "rep.pctOfTotal": "{pct}% del total",
  "rep.largestTx": "Mayores gastos",
  "rep.categoryBreakdown": "Desglose por categoría",
  "rep.plannedVsActual": "Planificado vs Real",
  "rep.colCategory": "Categoría",
  "rep.colWeeklyGoal": "Meta semanal",
  "rep.colDifference": "Diferencia",

  // Notifications page
  "ntf.subtitle": "{count} sin leer · Las alertas se guardan por 14 días",
  "ntf.markAllRead": "Marcar todas leídas",
  "ntf.filterAll": "Todas",
  "ntf.filterCritical": "Críticas",
  "ntf.filterWarning": "Advertencias",
  "ntf.filterReminder": "Recordatorios",
  "ntf.filterInfo": "Info",
  "ntf.emptyTitle": "¡Estás al día!",
  "ntf.emptyDesc":
    "No hay alertas con este filtro. Budget Buddy te avisará si algo necesita tu atención.",
  "ntf.markRead": "Marcar leída",
  "ntf.markUnread": "Marcar no leída",

  // Profile & subpages
  "prof.subtitle":
    "Administra tu cuenta, categorías, métodos de pago, exportaciones y tema.",
  "prof.cloudSync": "Sincronización Firebase",
  "prof.localStorage": "Almacenamiento local",
  "prof.guestTitle": "Actualmente usas Budget Buddy como invitado.",
  "prof.guestDesc":
    "Crea una cuenta cuando quieras sin perder tus presupuestos, movimientos ni logros.",
  "prof.saveMyData": "Guardar mis datos",
  "prof.catDesc": "Crear, editar, archivar y restaurar",
  "prof.pmDesc": "Efectivo, Débito, Crédito (solo archivar)",
  "prof.recExpDesc": "Recibos mensuales automáticos",
  "prof.recIncDesc": "Fuentes de ingreso sugeridas",
  "prof.achDesc": "{count} desbloqueados",
  "prof.preferences": "Preferencias de la cuenta",
  "prof.authLabel": "Acceso: {provider}",
  "prof.baseCurrency": "Moneda base",
  "prof.country": "País",
  "prof.timezone": "Zona horaria",
  "prof.switchToLight": "Cambiar a modo claro",
  "prof.switchToDark": "Cambiar a modo oscuro",
  "prof.goalsLabel": "Metas financieras (una por línea)",
  "prof.savePreferences": "Guardar preferencias",
  "prof.replayTutorial": "Ver tutorial del primer presupuesto",
  "prof.exportsTitle": "Exportar datos",
  "prof.exportsDesc":
    "Tus datos financieros te pertenecen. Exporta cuando quieras en CSV, Excel o respaldo JSON.",
  "prof.exportCsv": "Exportar CSV",
  "prof.exportExcel": "Exportar Excel (.xlsx)",
  "prof.exportJson": "Respaldo JSON",
  "prof.loadDemo": "Cargar datos demo (Alex · Julio 2026)",
  "prof.signOut": "Cerrar sesión",
  "prof.deleteAccount": "Eliminar cuenta",
  "prof.upgradeSubtitle": "Convierte tu cuenta invitada conservando el 100% de tus datos",
  "prof.convertAccount": "Convertir cuenta",
  "prof.deleteSubtitle": "Eliminar permanentemente todos tus datos",
  "prof.deleteWarning":
    "Esto eliminará permanentemente tu perfil, presupuestos, movimientos, categorías, métodos de pago, recurrentes, alertas y logros de este dispositivo.",
  "prof.deleteGuestConfirm": "Sí, eliminar todos los datos",
  "prof.deleteCodeNotice": "Código simulado de 6 dígitos enviado a {email}:",
  "prof.deleteCodeExpiry": "Expira en 10 minutos · Máximo 5 intentos",
  "prof.deleteCodeLabel": "Ingresa el código de 6 dígitos",
  "prof.deleteConfirmBtn": "Confirmar eliminación",
  "prof.deleteMaxAttempts":
    "Se alcanzó el máximo de 5 intentos. Se generó un nuevo código.",
  "prof.deleteWrongCode": "Código incorrecto. Quedan {left} intento(s).",

  // Categories
  "cat.title": "Categorías",
  "cat.subtitle":
    "Nunca se borran — las categorías archivadas se conservan en tus reportes históricos.",
  "cat.newBtn": "Nueva categoría",
  "cat.editTitle": "Editar categoría",
  "cat.archivedHeading": "Categorías archivadas",
  "cat.nameLabel": "Nombre de la categoría",
  "cat.namePlaceholder": "Supermercado, Mascotas, Salud…",
  "cat.colorLabel": "Color",
  "cat.iconLabel": "Ícono",
  "cat.createBtn": "Crear categoría",

  // Payment methods
  "pm.title": "Métodos de pago",
  "pm.subtitle":
    "Nunca se borran — los métodos archivados permanecen en tus reportes históricos.",
  "pm.addBtn": "Agregar método",
  "pm.editTitle": "Editar método de pago",
  "pm.addTitle": "Agregar método de pago",
  "pm.nameLabel": "Nombre",
  "pm.namePlaceholder": "BAC Débito, Ficohsa Crédito, Efectivo…",
  "pm.typeLabel": "Tipo",
  "pm.typeCash": "Efectivo",
  "pm.typeDebit": "Tarjeta de débito",
  "pm.typeCredit": "Tarjeta de crédito",
  "pm.defaultCurrency": "Moneda predeterminada",

  // Recurring expenses
  "re.title": "Gastos recurrentes",
  "re.subtitle":
    "Se generan cada mes; confirma el monto real para mejorar tu Puntaje de Salud.",
  "re.addBtn": "Agregar recibo",
  "re.generatedHeading": "Pagos generados este mes",
  "re.emptyTitle": "Aún no tienes gastos recurrentes",
  "re.emptyDesc":
    "Agrega alquiler, internet, luz o suscripciones para que Budget Buddy los incluya automáticamente cada mes.",
  "re.emptyBtn": "Agregar gasto recurrente",
  "re.editTitle": "Editar gasto recurrente",
  "re.addTitle": "Agregar gasto recurrente",
  "re.nameLabel": "Nombre del pago",
  "re.namePlaceholder": "Internet, Luz, Alquiler…",
  "re.expectedAmount": "Monto esperado",
  "re.dueDayLabel": "Día de pago (1–31)",
  "re.createBtn": "Crear gasto recurrente",
  "re.monthlyTotal": "Total mensual esperado",
  "re.activeCount": "{active} activos · {paused} pausados",
  "re.editActual": "Editar monto",
  "re.addToMonth": "Registrar en {month}",
  "re.loggedThisMonth": "Registrado este mes",
  "re.actualPromptTitle": "Confirmar monto real del recibo",
  "re.actualPromptSub": "Ajústalo si el recibo de este mes cambió respecto a lo esperado.",
  "btip.addTx": "Registra un nuevo gasto o ingreso",
  "btip.prevMonth": "Ir al mes anterior",
  "btip.nextMonth": "Ir al mes siguiente",
  "btip.themeToggle": "Cambiar entre tema claro y oscuro",
  "btip.alerts": "Ver tus alertas y notificaciones",
  "btip.tutorial": "Iniciar el recorrido guiado paso a paso",
  "btip.backProfile": "Volver a Perfil y Ajustes",
  "btip.healthBreakdown": "Mostrar u ocultar los 5 factores de tu puntaje",
  "btip.quickExpense": "Registrar un gasto rápidamente",
  "btip.quickIncome": "Registrar dinero que recibiste",
  "btip.quickBudget": "Abrir tu presupuesto mensual y categorías",
  "btip.quickReports": "Ver gráficos de gastos y reportes mensuales",
  "btip.wheelPlanned": "Ver cómo planeaste dividir tus ingresos",
  "btip.wheelActual": "Ver cuánto gastaste realmente por categoría",
  "btip.confirmBill": "Marcar este pago fijo como revisado este mes",
  "btip.editActualBill": "Cambiar el monto real antes de confirmar",
  "btip.approveRealloc": "Mover fondos para cubrir esta categoría automáticamente",
  "btip.viewList": "Ver movimientos como lista agrupada",
  "btip.viewCalendar": "Explorar totales diarios en el calendario",
  "btip.editTx": "Editar monto, categoría o fecha de este movimiento",
  "btip.deleteTx": "Eliminar este movimiento permanentemente",
  "btip.activateBudget": "Convertir en tu presupuesto mensual activo",
  "btip.archiveBudget": "Archivar este presupuesto para historial",
  "btip.newMonthBudget": "Crear un presupuesto para otro mes en 5 pasos",
  "btip.helperSavings": "Enviar todo el saldo sin asignar a Ahorro",
  "btip.helper503020": "Dividir ingresos: 50% Necesidades, 30% Ocio, 20% Ahorro",
  "btip.helperEven": "Repartir el saldo restante en partes iguales",
  "btip.helperReset": "Volver los controles a tus montos planificados",
  "btip.saveBudget": "Guardar todos los cambios de tu presupuesto",
  "btip.viewHistory": "Ver cambios anteriores de esta categoría",
  "btip.markAllRead": "Marcar todas las notificaciones como leídas",
  "btip.saveProfile": "Guardar tus preferencias y metas",
  "btip.exportCsv": "Descargar los movimientos del mes en formato CSV",
  "btip.exportExcel": "Descargar un libro completo de Excel (.xlsx)",
  "btip.exportJson": "Descargar un respaldo completo en JSON",
  "btip.loadDemo": "Cargar datos de ejemplo de Alex (Julio 2026)",
  "btip.signOut": "Cerrar sesión y limpiar caché local",
  "btip.deleteAccount": "Eliminar permanentemente tu cuenta y todos tus datos",
  "btip.saveMyData": "Pasar de invitado a cuenta guardada sin perder datos",
  "btip.addCategory": "Crear una categoría personalizada con ícono y color",
  "btip.editCategory": "Editar nombre, ícono o color de la categoría",
  "btip.archiveCategory": "Ocultar en nuevos presupuestos conservando reportes pasados",
  "btip.restoreCategory": "Reactivar esta categoría archivada",
  "btip.addPm": "Agregar efectivo, tarjeta de débito o crédito",
  "btip.editPm": "Editar detalles del método de pago",
  "btip.archivePm": "Ocultar en nuevos gastos conservando reportes pasados",
  "btip.restorePm": "Reactivar este método de pago archivado",
  "btip.addRecExp": "Agregar un pago mensual como alquiler, luz o internet",
  "btip.addRecInc": "Agregar una fuente fija de ingresos como salario",
  "btip.toggleActive": "Pausar o reactivar este registro para próximos meses",
  "btip.editItem": "Editar detalles y monto esperado",
  "btip.deleteItem": "Eliminar esta plantilla recurrente",
  "btip.logBillNow": "Generar este pago en el mes seleccionado",
  "btip.reportOverview": "Ver resumen, tendencia y mayores gastos",
  "btip.reportCategories": "Ver gasto real agrupado por categoría",
  "btip.reportActual": "Comparar lo planificado contra lo gastado",
  "btip.reportPayments": "Comparar gastos por Efectivo, Débito y Crédito",
  "btip.trendWeekly": "Mostrar gasto semana por semana este mes",
  "btip.trendMonthly": "Comparar ingresos y gastos entre meses",
  "btip.tourPrev": "Volver al paso anterior del recorrido",
  "btip.tourNext": "Ir al siguiente paso del recorrido",
  "btip.tourFinish": "Cerrar el recorrido y volver al inicio",
  "btip.currencyBtn": "Cambiar la moneda entre HNL y USD",
  "btip.txTypeExpense": "Registrar dinero que gastaste",
  "btip.txTypeIncome": "Registrar dinero que recibiste",
  "auth.continueGoogle": "Continuar con Google",
  "auth.passwordMin": "Contraseña (mín. 6 caracteres)",
  "auth.resetSent":
    "¡Correo de recuperación enviado! Revisa tu bandeja de entrada (y correo no deseado).",
  "auth.working": "Un momento…",
  "auth.localModeHint":
    "Modo local activo. Al agregar tus claves de Firebase se activará el inicio real en la nube.",
  "auth.legalNote": "Al continuar, aceptas nuestra",
  "auth.privacyPolicy": "Política de Privacidad",
  "auth.termsOfService": "Términos de Servicio",
  "auth.and": "y",
  "auth.deleteGoogleBtn": "Verificar con Google y eliminar",
  "auth.deleteGoogleHint":
    "Se abrirá una ventana de Google para confirmar tu identidad antes de borrar permanentemente tu cuenta.",
  "auth.deleteEmailHint":
    "Ingresa tu contraseña para confirmar tu identidad antes de borrar permanentemente tu cuenta y tus datos.",
  "auth.deletePasswordLabel": "Confirma tu contraseña",
  "auth.deleteConfirmBtn": "Confirmar y eliminar cuenta",
  "auth.deleting": "Eliminando…",
  "auth.upgradeWithGoogle": "Guardar mis datos con Google",
  "auth.upgradeOrEmail": "O GUARDAR CON CORREO Y CONTRASEÑA",
  "legal.lastUpdated": "Última actualización: 27 de diciembre de 2026",
  "legal.backHome": "Volver a Budget Buddy",

  // Recurring income
  "ri.title": "Ingresos recurrentes",
  "ri.subtitle":
    "Se sugieren automáticamente cada vez que creas un nuevo presupuesto mensual.",
  "ri.addBtn": "Agregar fuente",
  "ri.emptyTitle": "Aún no tienes ingresos recurrentes",
  "ri.emptyDesc":
    "Agrega tu salario o ingresos fijos para que crear el presupuesto del próximo mes tome segundos.",
  "ri.emptyBtn": "Agregar ingreso recurrente",
  "ri.perMonth": "/ mes",
  "ri.editTitle": "Editar ingreso recurrente",
  "ri.addTitle": "Agregar ingreso recurrente",
  "ri.sourceLabel": "Fuente",
  "ri.sourcePlaceholder": "Salario, Igualas, Freelance…",
  "ri.addSourceBtn": "Agregar fuente de ingreso",

  // Achievements
  "ach.title": "Logros",
  "ach.subtitle":
    "Metas discretas para celebrar buenos hábitos — {unlocked} de {total} desbloqueados.",
  "ach.unlockedHeading": "Desbloqueados ({count})",
  "ach.lockedHeading": "Por desbloquear ({count})",
  "ach.emptyUnlocked":
    "¡Sigue usando tu presupuesto y pronto aparecerá tu primer logro!",
  "ach.earned": "Obtenido {date}",
  "ach.repeatable": "Repetible cada mes",
};

export const TRANSLATIONS: Record<Language, Record<TranslationKey, string>> = {
  en,
  es,
};

export function translate(
  lang: Language,
  key: TranslationKey,
  vars?: Record<string, string | number>
): string {
  let str = TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

const CATEGORY_ES: Record<string, string> = {
  housing: "Vivienda",
  food: "Comida",
  savings: "Ahorro",
  transportation: "Transporte",
  utilities: "Servicios",
  entertainment: "Entretenimiento",
  loans: "Préstamos",
  "credit cards": "Tarjetas de Crédito",
  other: "Otros",
  unallocated: "Sin asignar",
};

export function translateCategoryName(name: string, lang: Language): string {
  if (lang !== "es") return name;
  return CATEGORY_ES[name.trim().toLowerCase()] ?? name;
}

const PM_ES: Record<string, string> = {
  cash: "Efectivo",
  "debit card": "Tarjeta de Débito",
  "credit card": "Tarjeta de Crédito",
  other: "Otro",
};

export function translatePaymentMethodName(name: string, lang: Language): string {
  if (lang !== "es") return name;
  return PM_ES[name.trim().toLowerCase()] ?? name;
}

const RECURRING_ES: Record<string, string> = {
  rent: "Alquiler",
  electricity: "Electricidad",
  water: "Agua",
  internet: "Internet",
  phone: "Teléfono",
  insurance: "Seguro",
  loans: "Préstamos",
  "streaming services": "Servicios de Streaming",
};

export function translateRecurringPresetName(name: string, lang: Language): string {
  if (lang !== "es") return name;
  return RECURRING_ES[name.trim().toLowerCase()] ?? name;
}

export function translateBudgetStatus(status: BudgetStatus, lang: Language): string {
  if (lang !== "es") return status;
  if (status === "draft") return "Borrador";
  if (status === "active") return "Activo";
  return "Archivado";
}

export function translateHealthLevel(level: string, lang: Language): string {
  if (lang !== "es") return level;
  switch (level) {
    case "Excellent":
      return "Excelente";
    case "Good":
      return "Bueno";
    case "Fair":
      return "Regular";
    case "Needs Attention":
      return "Requiere atención";
    case "At Risk":
      return "En riesgo";
    default:
      return level;
  }
}

const ACHIEVEMENTS_ES: Record<string, { name: string; description: string }> = {
  first_budget: {
    name: "Primer presupuesto creado",
    description: "Crea y guarda tu primer plan mensual de presupuesto.",
  },
  zero_based_pro: {
    name: "Pro del Base Cero",
    description: "Asigna el 100% de tus ingresos mensuales sin dejar nada sin asignar.",
  },
  under_budget: {
    name: "Bajo el presupuesto",
    description: "Mantén tus gastos mensuales totales por debajo de tus ingresos.",
  },
  streak_7_days: {
    name: "Racha de 7 días",
    description: "Registra ingresos o gastos en 7 días diferentes durante el mes.",
  },
  saved_more: {
    name: "Ahorraste más que el mes pasado",
    description: "Ahorra más este mes en comparación con el mes anterior.",
  },
  recurring_master: {
    name: "Maestro de pagos fijos",
    description: "Revisa y confirma todos tus pagos recurrentes generados del mes.",
  },
  budget_review_champ: {
    name: "Campeón de revisión",
    description: "Haz ajustes inteligentes a mitad de mes para mantener tu plan realista.",
  },
  six_months_streak: {
    name: "6 meses consecutivos",
    description: "Crea 6 presupuestos mensuales para consolidar tu hábito financiero.",
  },
};

export function translateAchievement(
  id: string,
  fallbackName: string,
  fallbackDesc: string,
  lang: Language
): { name: string; description: string } {
  if (lang !== "es") return { name: fallbackName, description: fallbackDesc };
  return ACHIEVEMENTS_ES[id] ?? { name: fallbackName, description: fallbackDesc };
}

export function getWeekdayLabels(lang: Language): string[] {
  return lang === "es"
    ? ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]
    : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
}
