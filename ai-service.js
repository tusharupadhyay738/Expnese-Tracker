
const AIService = {
  toMinorUnits(amount) {
    const numericAmount = Number(amount);
    return Number.isFinite(numericAmount) ? Math.round((numericAmount + Number.EPSILON) * 100) : 0;
  },

  getTransactionTotals(transactions) {
    let incomePaise = 0;
    let expensePaise = 0;

    transactions.forEach((tx) => {
      const amountPaise = this.toMinorUnits(tx.amount);
      if (tx.type === "income") incomePaise += amountPaise;
      else expensePaise += amountPaise;
    });

    return { incomePaise, expensePaise };
  },


  parseQuickAdd(input) {
    if (!input || !input.trim()) return null;
    const text = input.trim();
    const lower = text.toLowerCase();

    // 1. Detect Amount
    // Matches: 450, 450.50, ₹450, 450rs, rs.450, rs 450, 450 inr, 450 bucks
    let amount = null;
    const amountRegex = /(?:₹|rs\.?|inr|\$)?\s*(\d+(?:,\d+)*(?:\.\d{1,2})?)\s*(?:rs\.?|inr|rupees|bucks|\$)?/i;
    const amountMatch = text.match(amountRegex);
    if (amountMatch && amountMatch[1]) {
      amount = parseFloat(amountMatch[1].replace(/,/g, ""));
    }

    // 2. Detect Type (Income vs Expense)
    const incomeKeywords = ["salary", "earned", "credited", "received", "income", "bonus", "dividend", "interest", "freelance", "profit", "cashback", "refund"];
    const isIncome = incomeKeywords.some((kw) => lower.includes(kw));
    const type = isIncome ? "income" : "expense";

    // 3. Detect Category
    let category = "Other";
    const categoryKeywords = {
      Food: ["food", "groceries", "grocery", "dinner", "lunch", "breakfast", "cafe", "coffee", "restaurant", "swiggy", "zomato", "pizza", "burger", "drinks", "snacks", "tea", "eat", "meal", "supermarket"],
      Travel: ["travel", "uber", "ola", "cab", "taxi", "metro", "bus", "flight", "train", "petrol", "diesel", "fuel", "commute", "fare", "parking", "auto", "railway"],
      Bills: ["bill", "bills", "electricity", "water", "wifi", "internet", "broadband", "recharge", "mobile", "phone", "rent", "gas", "subscription", "netflix", "prime", "gym", "insurance", "fee", "emi"],
      Shopping: ["shopping", "clothes", "amazon", "flipkart", "shoes", "shirt", "pant", "electronics", "gadget", "watch", "mall", "myntra", "store", "purchase", "bought"],
      Salary: ["salary", "stipend", "paycheck", "wages", "allowance"]
    };

    for (const [cat, words] of Object.entries(categoryKeywords)) {
      if (words.some((w) => lower.includes(w))) {
        category = cat;
        break;
      }
    }
    if (type === "income" && category === "Other") {
      category = "Salary";
    }

    // 4. Detect Date
    const today = new Date();
    let targetDate = new Date(today);

    if (lower.includes("yesterday")) {
      targetDate.setDate(today.getDate() - 1);
    } else if (lower.includes("day before yesterday")) {
      targetDate.setDate(today.getDate() - 2);
    } else {
      // Look for YYYY-MM-DD or DD/MM/YYYY
      const dateIsoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
      if (dateIsoMatch) {
        targetDate = new Date(dateIsoMatch[1]);
      }
    }

    const yyyy = targetDate.getFullYear();
    const mm = String(targetDate.getMonth() + 1).padStart(2, "0");
    const dd = String(targetDate.getDate()).padStart(2, "0");
    const dateStr = `${yyyy}-${mm}-${dd}`;

    // 5. Clean Title
    let cleanTitle = text
      .replace(/(?:₹|rs\.?|inr|\$)?\s*\d+(?:,\d+)*(?:\.\d{1,2})?\s*(?:rs\.?|inr|rupees|bucks|\$)?/gi, "")
      .replace(/\b(spent|paid|bought|received|got|earned|credited|debited|for|on|at|yesterday|today|day before yesterday)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();

    // Capitalize first letter or fall back to Category name
    if (!cleanTitle || cleanTitle.length < 2) {
      cleanTitle = category !== "Other" ? category : (type === "income" ? "Income" : "Expense");
    } else {
      cleanTitle = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1);
    }

    return {
      title: cleanTitle,
      amount: amount && !isNaN(amount) ? amount : null,
      type,
      category,
      date: dateStr,
      confidence: amount ? "high" : "low"
    };
  },

  // ---- AI FINANCIAL AUDIT & INSIGHTS GENERATOR ----
  generateInsights(transactions) {
    if (!transactions || transactions.length === 0) {
      return {
        healthScore: 50,
        healthGrade: "No Data",
        healthColor: "#9ca3af",
        summaryText: "No transactions recorded yet. Add some income and expenses to generate personalized AI insights!",
        savingsRate: "0.0",
        topCategory: "None",
        topCategoryAmount: 0,
        anomalies: [],
        recommendations: [
          "Record all your daily expenses to establish a spending baseline.",
          "Add your primary source of monthly income.",
          "Categorize recurring bills (rent, utilities, subscriptions) early."
        ]
      };
    }

    let totalIncomePaise = 0;
    let totalExpensePaise = 0;
    const catTotalsPaise = {};

    transactions.forEach((tx) => {
      const amountPaise = this.toMinorUnits(tx.amount);
      if (tx.type === "income") {
        totalIncomePaise += amountPaise;
      } else {
        totalExpensePaise += amountPaise;
        catTotalsPaise[tx.category] = (catTotalsPaise[tx.category] || 0) + amountPaise;
      }
    });

    const totalIncome = totalIncomePaise / 100;
    const totalExpense = totalExpensePaise / 100;
    const catTotals = Object.fromEntries(
      Object.entries(catTotalsPaise).map(([category, amountPaise]) => [category, amountPaise / 100])
    );
    const netSavings = totalIncome - totalExpense;
    const savingsRate = totalIncome > 0 ? ((netSavings / totalIncome) * 100) : (totalExpense > 0 ? -100 : 0);

    // Top Category
    let topCategory = "None";
    let topCategoryAmount = 0;
    for (const [cat, amt] of Object.entries(catTotals)) {
      if (amt > topCategoryAmount) {
        topCategory = cat;
        topCategoryAmount = amt;
      }
    }
    const topCatPct = totalExpense > 0 ? Math.round((topCategoryAmount / totalExpense) * 100) : 0;

    // Anomalies Detection
    const expenses = transactions.filter((t) => t.type === "expense");
    const avgExpense = expenses.length > 0 ? (totalExpense / expenses.length) : 0;
    const anomalies = expenses
      .filter((tx) => tx.amount >= avgExpense * 2.5 && tx.amount >= 500)
      .map((tx) => ({
        title: tx.title,
        amount: tx.amount,
        date: tx.date,
        category: tx.category,
        factor: (tx.amount / (avgExpense || 1)).toFixed(1)
      }));

    // Calculate Financial Health Score (0 - 100)
    let score = 50;
    if (totalIncome > 0) {
      if (savingsRate >= 40) score = 95;
      else if (savingsRate >= 25) score = 85;
      else if (savingsRate >= 10) score = 70;
      else if (savingsRate >= 0) score = 55;
      else if (savingsRate >= -25) score = 35;
      else score = 20;
    } else if (totalExpense > 0) {
      score = 25; // Only spending, no recorded income
    }

    // Concentration penalty
    if (topCatPct > 60 && topCategory !== "Bills") {
      score = Math.max(15, score - 10);
    }

    let healthGrade = "Healthy";
    let healthColor = "#10B981"; // green
    if (score >= 85) {
      healthGrade = "Excellent 🌟";
      healthColor = "#10b981";
    } else if (score >= 70) {
      healthGrade = "Good 👍";
      healthColor = "#3b82f6";
    } else if (score >= 50) {
      healthGrade = "Fair ⚖️";
      healthColor = "#f59e0b";
    } else {
      healthGrade = "Needs Attention ⚠️";
      healthColor = "#ef4444";
    }

    // Recommendations generator
    const recs = [];
    if (totalIncome === 0 && totalExpense > 0) {
      recs.push("You haven't recorded any income yet. Log your monthly salary or earnings for an accurate savings calculation.");
    }
    if (savingsRate < 20 && totalIncome > 0) {
      recs.push(`Your current savings rate is ${savingsRate.toFixed(1)}%. Aim for at least 20% according to the popular 50/30/20 budgeting rule.`);
    } else if (savingsRate >= 30) {
      recs.push(`Great discipline! You are saving ${savingsRate.toFixed(1)}% of your income. Consider investing surplus funds.`);
    }

    if (topCatPct >= 40 && topCategory !== "None") {
      recs.push(`**${topCategory}** accounts for ${topCatPct}% (₹${topCategoryAmount.toFixed(0)}) of all spending. Look for quick optimization opportunities here.`);
    }

    if (catTotals["Food"] && catTotals["Food"] > (totalExpense * 0.35)) {
      recs.push("Dining & food consumption is currently above 35% of total expenses. Meal planning could save up to 15-25% this month.");
    }

    if (catTotals["Shopping"] && catTotals["Shopping"] > (totalExpense * 0.25)) {
      recs.push("Shopping takes up more than a quarter of your spending. Implement a 48-hour cooling-off rule before non-essential purchases.");
    }

    if (anomalies.length > 0) {
      const highest = anomalies[0];
      recs.push(`Large transaction flagged: **₹${highest.amount.toFixed(0)}** on *${highest.title}* was ${highest.factor}x higher than your average spend.`);
    }

    if (recs.length < 3) {
      recs.push("Review recurring subscriptions monthly to cancel unused memberships.");
    }

    const summaryText = totalIncome > 0
      ? `You have earned **₹${totalIncome.toFixed(2)}** and spent **₹${totalExpense.toFixed(2)}**, retaining **₹${netSavings.toFixed(2)}** (${savingsRate.toFixed(1)}% savings rate). Primary expense driver is **${topCategory}** (${topCatPct}%).`
      : `Total expenses recorded: **₹${totalExpense.toFixed(2)}** across ${transactions.length} transaction(s). Top category: **${topCategory}**.`;

    return {
      healthScore: score,
      healthGrade,
      healthColor,
      summaryText,
      savingsRate: savingsRate.toFixed(1),
      topCategory,
      topCategoryAmount,
      topCatPct,
      anomalies,
      recommendations: recs
    };
  },

  // ---- INTERACTIVE AI FINANCIAL ADVISOR CHATBOT ----
  async askAdvisor(question, transactions, apiKey = null) {
    const q = (question || "").trim();
    if (!q) return "Please ask a question regarding your expenses, income, or financial tips.";

    
    if (apiKey && apiKey.trim().length > 10) {
      try {
        const geminiResponse = await this.queryGemini(q, transactions, apiKey.trim());
        if (geminiResponse) return geminiResponse;
      } catch (err) {
        console.warn("Gemini API call failed, falling back to local AI engine:", err);
      }
    }

    
    return this.queryLocalAI(q, transactions);
  },

  
  queryLocalAI(question, transactions) {
    const q = question.toLowerCase();

    let totalIncomePaise = 0;
    let totalExpensePaise = 0;
    const catTotalsPaise = {};
    const expenses = [];

    transactions.forEach((tx) => {
      const amountPaise = this.toMinorUnits(tx.amount);
      const amt = amountPaise / 100;
      if (tx.type === "income") {
        totalIncomePaise += amountPaise;
      } else {
        totalExpensePaise += amountPaise;
        catTotalsPaise[tx.category] = (catTotalsPaise[tx.category] || 0) + amountPaise;
        expenses.push({ ...tx, amount: amt });
      }
    });

    const totalIncome = totalIncomePaise / 100;
    const totalExpense = totalExpensePaise / 100;
    const catTotals = Object.fromEntries(
      Object.entries(catTotalsPaise).map(([category, amountPaise]) => [category, amountPaise / 100])
    );

    
    if (q.includes("biggest") || q.includes("highest") || q.includes("largest") || q.includes("most expensive") || q.includes("max")) {
      if (expenses.length === 0) return "You don't have any expenses recorded yet.";
      const maxTx = expenses.reduce((prev, curr) => (curr.amount > prev.amount ? curr : prev), expenses[0]);
      return `Your largest single expense is **${maxTx.title}** for **₹${maxTx.amount.toFixed(2)}** in the *${maxTx.category}* category on ${maxTx.date}.`;
    }

    
    const categories = ["Food", "Travel", "Bills", "Shopping", "Salary", "Other"];
    for (const cat of categories) {
      if (q.includes(cat.toLowerCase())) {
        const catAmt = catTotals[cat] || 0;
        const catTxs = transactions.filter((t) => t.category.toLowerCase() === cat.toLowerCase());
        const pct = totalExpense > 0 ? ((catAmt / totalExpense) * 100).toFixed(1) : 0;
        if (catTxs.length === 0) {
          return `You currently have no recorded transactions under **${cat}**.`;
        }
        return `You have spent **₹${catAmt.toFixed(2)}** on **${cat}** across ${catTxs.length} transaction(s), which represents **${pct}%** of your total expenses. Recent items: ${catTxs.slice(0, 3).map((t) => `${t.title} (₹${t.amount})`).join(", ")}.`;
      }
    }

    
    if (q.includes("save") || q.includes("saving") || q.includes("savings") || q.includes("balance") || q.includes("left")) {
      const balance = totalIncome - totalExpense;
      const rate = totalIncome > 0 ? ((balance / totalIncome) * 100).toFixed(1) : 0;
      return `Your current balance is **₹${balance.toFixed(2)}** (Income: ₹${totalIncome.toFixed(2)} | Expenses: ₹${totalExpense.toFixed(2)}). Your savings rate is **${rate}%**. Aiming for 20-30% savings monthly helps build an emergency fund.`;
    }

    
    if (q.includes("how to") || q.includes("tips") || q.includes("advice") || q.includes("cut") || q.includes("reduce") || q.includes("budget")) {
      let topCat = "Expenses";
      let topAmt = 0;
      for (const [c, a] of Object.entries(catTotals)) {
        if (a > topAmt) {
          topCat = c;
          topAmt = a;
        }
      }
      return `💡 **AI Financial Tip**: Your highest expenditure is on **${topCat}** (₹${topAmt.toFixed(2)}). 
1. Try capping ${topCat} to a strict weekly limit.
2. Follow the 50/30/20 rule: 50% on Needs (Bills, Groceries), 30% on Wants (Dining, Shopping), and 20% directly into Savings.
3. Review auto-renewing subscriptions and cancel anything you haven't used in 30 days.`;
    }

    
    if (q.includes("total") || q.includes("spent") || q.includes("overview") || q.includes("summary") || q.includes("how much")) {
      const balance = totalIncome - totalExpense;
      return `📊 **Financial Summary**:
• Total Income: **₹${totalIncome.toFixed(2)}**
• Total Expenses: **₹${totalExpense.toFixed(2)}**
• Net Balance: **₹${balance.toFixed(2)}**
• Total Transactions: **${transactions.length}**`;
    }

    
    return `I analyzed your ${transactions.length} transactions. You can ask me things like:
• *"What was my biggest expense?"*
• *"How much did I spend on Food?"*
• *"What is my savings rate?"*
• *"How can I cut expenses by 15%?"*`;
  },

  
  async queryGemini(question, transactions, apiKey) {
    const summary = transactions.map((t) => `${t.date} | ${t.type} | ${t.category} | ${t.title} | ₹${t.amount}`).join("\n");
    const systemPrompt = `You are an expert AI financial advisor integrated into an Expense Tracker app.
Analyze the user's transaction data below to answer their question clearly, concisely, and helpfully with actionable advice in markdown format. Currency is INR (₹).

User's Transactions:
${summary || "No transactions recorded yet."}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const payload = {
      contents: [
        {
          role: "user",
          parts: [{ text: `${systemPrompt}\n\nUser Question: ${question}` }]
        }
      ],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 500
      }
    };

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error(`Gemini API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
  }
};
