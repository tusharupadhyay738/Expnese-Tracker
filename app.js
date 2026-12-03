// ============================================================
// EXPENSE TRACKER — CORE APPLICATION LOGIC, CHARTS & AI ENGINE
// ============================================================

const form = document.getElementById("transaction-form");
const listEl = document.getElementById("transaction-list");

const totalIncomeEl = document.getElementById("total-income");
const totalExpenseEl = document.getElementById("total-expense");
const totalBalanceEl = document.getElementById("total-balance");
const dataErrorEl = document.getElementById("data-error");

let currentUserId = null;
let unsubscribeSnapshot = null;
let currentTransactions = [];

// Chart.js instances
let categoryChartInstance = null;
let comparisonChartInstance = null;

// Pending AI Quick Add object
let pendingQuickAdd = null;

function showDataError(message) {
  dataErrorEl.textContent = message;
  dataErrorEl.classList.remove("hidden");
}

function getFirestoreErrorMessage(error) {
  if (error.code === "permission-denied") {
    return "Firebase denied access to your transactions. Ask the Firebase project owner to check the Firestore rules.";
  }
  return `Could not access transactions: ${error.message}`;
}

// ---- THEME MANAGEMENT ----
const themeToggles = document.querySelectorAll(".theme-toggle");

function setTheme(isDark) {
  document.body.classList.toggle("dark-theme", isDark);
  localStorage.setItem("expense-tracker-theme", isDark ? "dark" : "light");
  themeToggles.forEach((toggle) => {
    toggle.textContent = isDark ? "☀️ Light theme" : "🌙 Dark theme";
    toggle.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
  });

  // Re-render charts with updated theme colors
  if (currentTransactions && currentTransactions.length > 0) {
    initOrUpdateCharts(currentTransactions);
  }
}

setTheme(localStorage.getItem("expense-tracker-theme") === "dark");
themeToggles.forEach((toggle) => {
  toggle.addEventListener("click", () => {
    setTheme(!document.body.classList.contains("dark-theme"));
  });
});

// Set default transaction date to today
const dateInput = document.getElementById("date");
if (dateInput) {
  dateInput.value = new Date().toISOString().split("T")[0];
}

// ---- ADD TRANSACTION (MANUAL FORM) ----
form.addEventListener("submit", (e) => {
  e.preventDefault();

  const title = document.getElementById("title").value.trim();
  const amount = parseFloat(document.getElementById("amount").value);
  const type = document.getElementById("type").value;
  const category = document.getElementById("category").value;
  const date = document.getElementById("date").value;

  if (!title || isNaN(amount) || amount <= 0 || !date) return;
  if (!currentUserId) {
    alert("Please log in before adding transactions.");
    return;
  }

  const uid = currentUserId;
  db.collection("users")
    .doc(uid)
    .collection("transactions")
    .add({
      title,
      amount,
      type,
      category,
      date,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    })
    .then(() => {
      if (currentUserId !== uid) return;
      dataErrorEl.classList.add("hidden");
      form.reset();
      if (dateInput) dateInput.value = new Date().toISOString().split("T")[0];
    })
    .catch((error) => {
      if (currentUserId === uid) showDataError(getFirestoreErrorMessage(error));
    });
});

function clearTransactions() {
  unsubscribeSnapshot?.();
  unsubscribeSnapshot = null;
  currentUserId = null;
  currentTransactions = [];
  pendingQuickAdd = null;
  listEl.replaceChildren();
  dataErrorEl.classList.add("hidden");
  form.reset();
  if (dateInput) dateInput.value = new Date().toISOString().split("T")[0];
  aiQuickInput.value = "";
  aiQuickPreview.classList.add("hidden");
  chatMessages.replaceChildren(chatGreeting);
  chatInput.value = "";
  aiSettingsModal.classList.add("hidden");
  geminiApiKeyInput.value = "";
  updateSummary([]);
  initOrUpdateCharts([]);
  updateAIInsights([]);
}

// ---- LOAD TRANSACTIONS (REAL-TIME SNAPSHOT) ----
function loadTransactions(uid) {
  clearTransactions();
  currentUserId = uid;
  unsubscribeSnapshot = db
    .collection("users")
    .doc(uid)
    .collection("transactions")
    .orderBy("date", "desc")
    .onSnapshot((snapshot) => {
      const transactions = [];
      snapshot.forEach((doc) => {
        transactions.push({ id: doc.id, ...doc.data() });
      });

      currentTransactions = transactions;
      renderTransactions(transactions);
      updateSummary(transactions);
      initOrUpdateCharts(transactions);
      updateAIInsights(transactions);
    }, (error) => {
      showDataError(getFirestoreErrorMessage(error));
    });
}

// ---- RENDER TRANSACTION LIST ----
function renderTransactions(transactions) {
  listEl.innerHTML = "";

  if (transactions.length === 0) {
    listEl.innerHTML = "<p style='color:#94a3b8; padding: 12px 0;'>No transactions yet. Add one above or try the AI Quick-Add!</p>";
    return;
  }

  transactions.forEach((tx) => {
    const li = document.createElement("li");

    li.innerHTML = `
      <div class="tx-info">
        <div class="tx-title">${escapeHtml(tx.title)}</div>
        <div class="tx-meta">${escapeHtml(tx.category)} • ${escapeHtml(tx.date)}</div>
      </div>
      <div style="display:flex; align-items:center;">
        <span class="tx-amount ${tx.type === "income" ? "income" : "expense"}">
          ${tx.type === "income" ? "+" : "-"}₹${Number(tx.amount).toFixed(2)}
        </span>
        <button class="delete-btn" type="button" title="Delete transaction">✕</button>
      </div>
    `;

    li.querySelector(".delete-btn").addEventListener("click", () => {
      db.collection("users")
        .doc(currentUserId)
        .collection("transactions")
        .doc(tx.id)
        .delete()
        .catch((error) => showDataError(getFirestoreErrorMessage(error)));
    });
    listEl.appendChild(li);
  });
}

// ---- UPDATE SUMMARY CARDS ----
function updateSummary(transactions) {
  const { incomePaise, expensePaise } = AIService.getTransactionTotals(transactions);
  const income = incomePaise / 100;
  const expense = expensePaise / 100;
  const balance = (incomePaise - expensePaise) / 100;

  totalIncomeEl.textContent = `₹${income.toFixed(2)}`;
  totalExpenseEl.textContent = `₹${expense.toFixed(2)}`;
  totalBalanceEl.textContent = `₹${balance.toFixed(2)}`;
}

// ============================================================
// CHARTS (CHART.JS) INTEGRATION
// ============================================================

function initOrUpdateCharts(transactions) {
  if (typeof Chart === "undefined") return;

  const isDark = document.body.classList.contains("dark-theme");
  const textColor = isDark ? "#cbd5e1" : "#475569";
  const gridColor = isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.06)";

  // 1. Expense Breakdown by Category
  const catTotalsPaise = {
    Food: 0,
    Travel: 0,
    Bills: 0,
    Shopping: 0,
    Salary: 0,
    Other: 0
  };

  const totals = AIService.getTransactionTotals(transactions);
  const totalIncome = totals.incomePaise / 100;
  const totalExpense = totals.expensePaise / 100;
  let totalExpensesFoundPaise = 0;

  transactions.forEach((tx) => {
    const amountPaise = AIService.toMinorUnits(tx.amount);
    if (tx.type === "expense") {
      const cat = catTotalsPaise.hasOwnProperty(tx.category) ? tx.category : "Other";
      catTotalsPaise[cat] += amountPaise;
      totalExpensesFoundPaise += amountPaise;
    }
  });
  const catTotals = Object.fromEntries(
    Object.entries(catTotalsPaise).map(([category, amountPaise]) => [category, amountPaise / 100])
  );
  const totalExpensesFound = totalExpensesFoundPaise / 100;

  const catCanvas = document.getElementById("categoryChart");
  const catEmpty = document.getElementById("category-chart-empty");

  if (totalExpensesFound === 0) {
    if (catCanvas) catCanvas.style.display = "none";
    if (catEmpty) catEmpty.classList.remove("hidden");
  } else {
    if (catCanvas) catCanvas.style.display = "block";
    if (catEmpty) catEmpty.classList.add("hidden");

    const categories = Object.keys(catTotals);
    const amounts = categories.map((c) => catTotals[c]);
    const palette = {
      Food: "#f59e0b",
      Travel: "#3b82f6",
      Bills: "#ef4444",
      Shopping: "#ec4899",
      Salary: "#10b981",
      Other: "#8b5cf6"
    };
    const bgColors = categories.map((c) => palette[c] || "#64748b");

    if (categoryChartInstance) {
      categoryChartInstance.data.labels = categories;
      categoryChartInstance.data.datasets[0].data = amounts;
      categoryChartInstance.data.datasets[0].backgroundColor = bgColors;
      categoryChartInstance.options.plugins.legend.labels.color = textColor;
      categoryChartInstance.update();
    } else if (catCanvas) {
      const ctx = catCanvas.getContext("2d");
      categoryChartInstance = new Chart(ctx, {
        type: "doughnut",
        data: {
          labels: categories,
          datasets: [
            {
              data: amounts,
              backgroundColor: bgColors,
              borderWidth: isDark ? 2 : 1,
              borderColor: isDark ? "#1e293b" : "#ffffff",
              hoverOffset: 6
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: "bottom",
              labels: {
                color: textColor,
                boxWidth: 12,
                font: { size: 11.5, family: "Segoe UI, sans-serif" }
              }
            },
            tooltip: {
              callbacks: {
                label: function (context) {
                  const val = context.parsed || 0;
                  const pct = totalExpensesFound > 0 ? ((val / totalExpensesFound) * 100).toFixed(1) : 0;
                  return ` ${context.label}: ₹${val.toFixed(2)} (${pct}%)`;
                }
              }
            }
          },
          cutout: "68%"
        }
      });
    }
  }

  // 2. Income vs Expense Comparison Bar Chart
  const compCanvas = document.getElementById("comparisonChart");
  const compEmpty = document.getElementById("comparison-chart-empty");

  if (transactions.length === 0) {
    if (compCanvas) compCanvas.style.display = "none";
    if (compEmpty) compEmpty.classList.remove("hidden");
  } else {
    if (compCanvas) compCanvas.style.display = "block";
    if (compEmpty) compEmpty.classList.add("hidden");

    if (comparisonChartInstance) {
      comparisonChartInstance.data.datasets[0].data = [totalIncome, totalExpense];
      comparisonChartInstance.options.scales.x.ticks.color = textColor;
      comparisonChartInstance.options.scales.x.grid.color = gridColor;
      comparisonChartInstance.options.scales.y.ticks.color = textColor;
      comparisonChartInstance.options.scales.y.grid.color = gridColor;
      comparisonChartInstance.options.plugins.legend.labels.color = textColor;
      comparisonChartInstance.update();
    } else if (compCanvas) {
      const ctx2 = compCanvas.getContext("2d");
      comparisonChartInstance = new Chart(ctx2, {
        type: "bar",
        data: {
          labels: ["Total Income", "Total Expense"],
          datasets: [
            {
              label: "Amount (₹)",
              data: [totalIncome, totalExpense],
              backgroundColor: ["#10b981", "#ef4444"],
              borderRadius: 8,
              maxBarThickness: 48
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: function (ctx) {
                  return ` ₹${ctx.parsed.y.toFixed(2)}`;
                }
              }
            }
          },
          scales: {
            x: {
              ticks: { color: textColor, font: { size: 12 } },
              grid: { display: false }
            },
            y: {
              ticks: {
                color: textColor,
                callback: (v) => "₹" + v
              },
              grid: { color: gridColor }
            }
          }
        }
      });
    }
  }
}

// ============================================================
// AI FINANCIAL ASSISTANT INTEGRATION
// ============================================================

// 1. AI Quick-Add Natural Language Parser
const aiQuickInput = document.getElementById("ai-quick-input");
const aiQuickBtn = document.getElementById("ai-quick-btn");
const aiQuickPreview = document.getElementById("ai-quick-preview");
const previewTypeBadge = document.getElementById("preview-type-badge");
const previewTitle = document.getElementById("preview-title");
const previewAmount = document.getElementById("preview-amount");
const previewMeta = document.getElementById("preview-meta");
const aiQuickConfirmBtn = document.getElementById("ai-quick-confirm-btn");
const aiQuickCancelBtn = document.getElementById("ai-quick-cancel-btn");

function handleAIQuickParse() {
  const query = aiQuickInput.value.trim();
  if (!query) return;

  const parsed = AIService.parseQuickAdd(query);
  if (!parsed || !parsed.amount) {
    alert("Could not detect the amount from your description. Please include an amount (e.g. 'Spent 350 on lunch').");
    return;
  }

  pendingQuickAdd = parsed;

  previewTypeBadge.textContent = parsed.type.toUpperCase();
  previewTypeBadge.className = `badge ${parsed.type === "income" ? "income-badge" : "expense-badge"}`;
  previewTypeBadge.style.background = parsed.type === "income" ? "#10b981" : "#ef4444";
  previewTypeBadge.style.color = "#fff";

  previewTitle.textContent = parsed.title;
  previewAmount.textContent = `${parsed.type === "income" ? "+" : "-"}₹${parsed.amount.toFixed(2)}`;
  previewMeta.textContent = `[${parsed.category} • ${parsed.date}]`;

  aiQuickPreview.classList.remove("hidden");
}

if (aiQuickBtn) {
  aiQuickBtn.addEventListener("click", handleAIQuickParse);
}

if (aiQuickInput) {
  aiQuickInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAIQuickParse();
    }
  });
}

if (aiQuickConfirmBtn) {
  aiQuickConfirmBtn.addEventListener("click", () => {
    if (!pendingQuickAdd) return;
    if (!currentUserId) {
      alert("Please log in to add transactions.");
      return;
    }

    db.collection("users")
      .doc(currentUserId)
      .collection("transactions")
      .add({
        title: pendingQuickAdd.title,
        amount: pendingQuickAdd.amount,
        type: pendingQuickAdd.type,
        category: pendingQuickAdd.category,
        date: pendingQuickAdd.date,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      })
      .then(() => {
        dataErrorEl.classList.add("hidden");
        aiQuickInput.value = "";
        aiQuickPreview.classList.add("hidden");
        pendingQuickAdd = null;
      })
      .catch((err) => showDataError(getFirestoreErrorMessage(err)));
  });
}

if (aiQuickCancelBtn) {
  aiQuickCancelBtn.addEventListener("click", () => {
    aiQuickPreview.classList.add("hidden");
    pendingQuickAdd = null;
  });
}

// 2. AI Spending Insights & Health Score
const healthScoreVal = document.getElementById("health-score-val");
const healthGradeText = document.getElementById("health-grade-text");
const healthSavingsRate = document.getElementById("health-savings-rate");
const aiSummaryText = document.getElementById("ai-summary-text");
const aiRecsList = document.getElementById("ai-recs-list");
const refreshInsightsBtn = document.getElementById("refresh-insights-btn");

function updateAIInsights(transactions) {
  if (!healthScoreVal) return;
  const insights = AIService.generateInsights(transactions);

  healthScoreVal.textContent = insights.healthScore;
  healthGradeText.textContent = insights.healthGrade;
  healthGradeText.style.color = insights.healthColor;
  healthSavingsRate.textContent = `Savings Rate: ${insights.savingsRate}%`;

  // Render markdown bold tags in summary text cleanly
  aiSummaryText.innerHTML = escapeHtml(insights.summaryText).replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");

  aiRecsList.innerHTML = "";
  insights.recommendations.forEach((rec) => {
    const li = document.createElement("li");
    li.innerHTML = escapeHtml(rec)
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>");
    aiRecsList.appendChild(li);
  });
}

if (refreshInsightsBtn) {
  refreshInsightsBtn.addEventListener("click", () => {
    updateAIInsights(currentTransactions);
  });
}

// 3. AI Financial Advisor Chatbot
const chatMessages = document.getElementById("chat-messages");
const chatGreeting = chatMessages.firstElementChild;
const chatForm = document.getElementById("chat-form");
const chatInput = document.getElementById("chat-input");
const aiEngineStatus = document.getElementById("ai-engine-status");

function updateEngineStatus() {
  if (!aiEngineStatus) return;
  const savedKey = localStorage.getItem("expense-tracker-gemini-key");
  if (savedKey && savedKey.trim().length > 10) {
    aiEngineStatus.textContent = "Gemini Cloud AI 🚀";
    aiEngineStatus.style.background = "#dcfce7";
    aiEngineStatus.style.color = "#15803d";
  } else {
    aiEngineStatus.textContent = "Local Intelligence ⚡";
    aiEngineStatus.style.background = "#ede9fe";
    aiEngineStatus.style.color = "#6d28d9";
  }
}
updateEngineStatus();

function appendChatMessage(sender, text) {
  const bubble = document.createElement("div");
  bubble.className = `chat-bubble ${sender}`;
  // Basic markdown rendering for bold
  bubble.innerHTML = escapeHtml(text).replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  chatMessages.appendChild(bubble);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return bubble;
}

async function handleChatSubmit(questionText) {
  const query = (questionText || chatInput.value).trim();
  if (!query) return;

  appendChatMessage("user", query);
  chatInput.value = "";

  const thinkingBubble = appendChatMessage("ai", "Analyzing your financial data...");

  const apiKey = localStorage.getItem("expense-tracker-gemini-key");
  try {
    const answer = await AIService.askAdvisor(query, currentTransactions, apiKey);
    thinkingBubble.innerHTML = escapeHtml(answer)
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>");
  } catch (err) {
    thinkingBubble.textContent = "Sorry, I encountered an issue analyzing your data. Please try again.";
  }
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

if (chatForm) {
  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    handleChatSubmit();
  });
}

// Prompt chips handler
document.querySelectorAll(".prompt-chips .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const q = chip.getAttribute("data-q");
    if (q) handleChatSubmit(q);
  });
});

// 4. AI Settings Modal (Gemini API Key)
const aiSettingsBtn = document.getElementById("ai-settings-btn");
const aiSettingsModal = document.getElementById("ai-settings-modal");
const closeModalBtn = document.getElementById("close-modal-btn");
const geminiApiKeyInput = document.getElementById("gemini-api-key");
const saveApiKeyBtn = document.getElementById("save-api-key-btn");
const clearApiKeyBtn = document.getElementById("clear-api-key-btn");

if (aiSettingsBtn && aiSettingsModal) {
  aiSettingsBtn.addEventListener("click", () => {
    geminiApiKeyInput.value = localStorage.getItem("expense-tracker-gemini-key") || "";
    aiSettingsModal.classList.remove("hidden");
  });

  closeModalBtn.addEventListener("click", () => {
    aiSettingsModal.classList.add("hidden");
  });

  saveApiKeyBtn.addEventListener("click", () => {
    const key = geminiApiKeyInput.value.trim();
    if (key) {
      localStorage.setItem("expense-tracker-gemini-key", key);
      alert("Google Gemini API Key saved successfully!");
    } else {
      localStorage.removeItem("expense-tracker-gemini-key");
    }
    updateEngineStatus();
    aiSettingsModal.classList.add("hidden");
  });

  clearApiKeyBtn.addEventListener("click", () => {
    localStorage.removeItem("expense-tracker-gemini-key");
    geminiApiKeyInput.value = "";
    updateEngineStatus();
    alert("API Key cleared. Switched to Local Intelligence mode.");
    aiSettingsModal.classList.add("hidden");
  });
}

// Utility: Escape HTML
function escapeHtml(str) {
  if (!str) return "";
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
