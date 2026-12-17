(() => {
  const STORAGE_KEY = "ledgerly_budget_v1";

  const CATEGORIES = {
    expense: [
      { id: "housing", name: "Housing", color: "#2563eb" },
      { id: "groceries", name: "Groceries", color: "#10b981" },
      { id: "dining", name: "Dining Out", color: "#f59e0b" },
      { id: "transport", name: "Transport", color: "#8b5cf6" },
      { id: "utilities", name: "Utilities", color: "#06b6d4" },
      { id: "entertainment", name: "Entertainment", color: "#ec4899" },
      { id: "other_expense", name: "Other", color: "#64748b" },
    ],
    income: [
      { id: "salary", name: "Salary", color: "#059669" },
      { id: "freelance", name: "Freelance", color: "#0d9488" },
      { id: "other_income", name: "Other Income", color: "#6366f1" },
    ],
  };

  const ALL_CATEGORIES = [...CATEGORIES.expense, ...CATEGORIES.income];
  const CATEGORY_MAP = Object.fromEntries(ALL_CATEGORIES.map((c) => [c.id, c]));

  const DEFAULT_BUDGETS = {
    housing: 1400,
    groceries: 450,
    dining: 200,
    transport: 180,
    utilities: 160,
    entertainment: 120,
    other_expense: 150,
  };

  function getCurrentMonth() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  }

  function getTodayDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
          budgets: { ...DEFAULT_BUDGETS, ...(parsed.budgets || {}) },
        };
      }
    } catch {
      // Fall back to empty state if storage is corrupted
    }
    return {
      transactions: [],
      budgets: { ...DEFAULT_BUDGETS },
    };
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function formatCurrency(amount) {
    const abs = Math.abs(amount);
    const formatted = abs.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return amount < 0 ? `-$${formatted}` : `$${formatted}`;
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  let state = loadState();
  let selectedMonth = getCurrentMonth();

  // DOM references
  const monthFilter = document.getElementById("monthFilter");
  const loadSampleBtn = document.getElementById("loadSampleBtn");
  const exportCsvBtn = document.getElementById("exportCsvBtn");
  const clearDataBtn = document.getElementById("clearDataBtn");

  const totalIncomeEl = document.getElementById("totalIncome");
  const totalExpensesEl = document.getElementById("totalExpenses");
  const netBalanceEl = document.getElementById("netBalance");
  const budgetRemainingEl = document.getElementById("budgetRemaining");
  const budgetHintEl = document.getElementById("budgetHint");

  const txForm = document.getElementById("transactionForm");
  const typeRadios = txForm.querySelectorAll('input[name="type"]');
  const txAmount = document.getElementById("txAmount");
  const txDate = document.getElementById("txDate");
  const txCategory = document.getElementById("txCategory");
  const txDescription = document.getElementById("txDescription");

  const categoryBudgetsList = document.getElementById("categoryBudgetsList");
  const totalBudgetedLabel = document.getElementById("totalBudgetedLabel");
  const spendingChart = document.getElementById("spendingChart");
  const breakdownTotal = document.getElementById("breakdownTotal");

  const searchInput = document.getElementById("searchInput");
  const typeFilter = document.getElementById("typeFilter");
  const categoryFilter = document.getElementById("categoryFilter");
  const transactionList = document.getElementById("transactionList");
  const emptyState = document.getElementById("emptyState");

  function getSelectedType() {
    const checked = txForm.querySelector('input[name="type"]:checked');
    return checked ? checked.value : "expense";
  }

  function populateFormCategories(type) {
    const list = CATEGORIES[type] || CATEGORIES.expense;
    txCategory.innerHTML = list
      .map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`)
      .join("");
  }

  function populateFilterCategories() {
    const options = ALL_CATEGORIES.map(
      (c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`
    ).join("");
    categoryFilter.innerHTML = `<option value="all">All Categories</option>${options}`;
  }

  function getMonthTransactions() {
    return state.transactions.filter((tx) => tx.date.startsWith(selectedMonth));
  }

  function renderSummary(monthTxs) {
    let income = 0;
    let expenses = 0;

    for (const tx of monthTxs) {
      if (tx.type === "income") income += tx.amount;
      else expenses += tx.amount;
    }

    const net = income - expenses;
    const totalBudget = Object.values(state.budgets).reduce((sum, val) => sum + (Number(val) || 0), 0);
    const remaining = totalBudget - expenses;

    totalIncomeEl.textContent = formatCurrency(income);
    totalExpensesEl.textContent = formatCurrency(expenses);
    netBalanceEl.textContent = formatCurrency(net);
    netBalanceEl.className = `card-value ${net > 0 ? "positive" : net < 0 ? "negative" : ""}`;

    if (totalBudget > 0) {
      budgetRemainingEl.textContent = formatCurrency(remaining);
      budgetRemainingEl.className = `card-value ${remaining >= 0 ? "positive" : "negative"}`;
      budgetHintEl.textContent = `of ${formatCurrency(totalBudget)} monthly limit`;
    } else {
      budgetRemainingEl.textContent = "$0.00";
      budgetRemainingEl.className = "card-value";
      budgetHintEl.textContent = "No category limits set";
    }
  }

  function renderCategoryBudgets(monthTxs) {
    const spentByCat = {};
    for (const tx of monthTxs) {
      if (tx.type === "expense") {
        spentByCat[tx.category] = (spentByCat[tx.category] || 0) + tx.amount;
      }
    }

    let totalBudgeted = 0;
    categoryBudgetsList.innerHTML = "";

    for (const cat of CATEGORIES.expense) {
      const limit = Number(state.budgets[cat.id]) || 0;
      const spent = spentByCat[cat.id] || 0;
      totalBudgeted += limit;

      const pct = limit > 0 ? Math.min((spent / limit) * 100, 100) : spent > 0 ? 100 : 0;
      const statusClass = limit > 0 && spent >= limit ? "over" : limit > 0 && spent / limit >= 0.75 ? "warn" : "";

      const item = document.createElement("div");
      item.className = "budget-item";
      item.innerHTML = `
        <div class="budget-item-top">
          <span class="budget-cat-name">
            <span class="cat-dot" style="background:${cat.color}"></span>
            ${escapeHtml(cat.name)}
          </span>
          <div class="budget-controls">
            <span>${formatCurrency(spent)} / $</span>
            <input
              type="number"
              min="0"
              step="10"
              class="budget-limit-input"
              aria-label="${escapeHtml(cat.name)} monthly limit"
              value="${limit}"
              data-category="${cat.id}"
            />
          </div>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${statusClass}" style="width:${pct}%"></div>
        </div>
      `;

      const input = item.querySelector(".budget-limit-input");
      input.addEventListener("change", (e) => {
        const nextVal = Math.max(0, Number(e.target.value) || 0);
        state.budgets[cat.id] = nextVal;
        saveState();
        render();
      });

      categoryBudgetsList.appendChild(item);
    }

    totalBudgetedLabel.textContent = `${formatCurrency(totalBudgeted)} budgeted`;
  }

  function renderSpendingChart(monthTxs) {
    const expenses = monthTxs.filter((tx) => tx.type === "expense");
    const total = expenses.reduce((sum, tx) => sum + tx.amount, 0);
    breakdownTotal.textContent = formatCurrency(total);

    if (total === 0) {
      spendingChart.innerHTML = `<p class="empty-state">No expenses recorded for this month yet.</p>`;
      return;
    }

    const totalsByCat = {};
    for (const tx of expenses) {
      totalsByCat[tx.category] = (totalsByCat[tx.category] || 0) + tx.amount;
    }

    const entries = Object.entries(totalsByCat)
      .map(([catId, amount]) => ({
        cat: CATEGORY_MAP[catId] || { name: catId, color: "#64748b" },
        amount,
      }))
      .sort((a, b) => b.amount - a.amount);

    const size = 160;
    const strokeWidth = 22;
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;

    let offset = 0;
    const segments = entries
      .map((entry) => {
        const fraction = entry.amount / total;
        const dash = fraction * circumference;
        const segment = `
          <circle
            cx="${size / 2}"
            cy="${size / 2}"
            r="${radius}"
            fill="none"
            stroke="${entry.cat.color}"
            stroke-width="${strokeWidth}"
            stroke-dasharray="${dash} ${circumference - dash}"
            stroke-dashoffset="${-offset}"
          />
        `;
        offset += dash;
        return segment;
      })
      .join("");

    const legend = entries
      .map((entry) => {
        const pct = Math.round((entry.amount / total) * 100);
        return `
          <div class="legend-row">
            <span class="legend-label">
              <span class="cat-dot" style="background:${entry.cat.color}"></span>
              ${escapeHtml(entry.cat.name)} (${pct}%)
            </span>
            <span class="legend-amount">${formatCurrency(entry.amount)}</span>
          </div>
        `;
      })
      .join("");

    spendingChart.innerHTML = `
      <div class="donut-wrap">
        <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg)">
          ${segments}
        </svg>
        <div class="donut-center">
          <small>Spent</small>
          <strong>${formatCurrency(total)}</strong>
        </div>
      </div>
      <div class="chart-legend">${legend}</div>
    `;
  }

  function renderTransactions(monthTxs) {
    const query = searchInput.value.trim().toLowerCase();
    const typeVal = typeFilter.value;
    const catVal = categoryFilter.value;

    const filtered = monthTxs
      .filter((tx) => {
        if (typeVal !== "all" && tx.type !== typeVal) return false;
        if (catVal !== "all" && tx.category !== catVal) return false;
        if (query && !tx.description.toLowerCase().includes(query)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

    transactionList.innerHTML = "";
    emptyState.hidden = filtered.length > 0;

    for (const tx of filtered) {
      const cat = CATEGORY_MAP[tx.category] || { name: tx.category, color: "#64748b" };
      const isIncome = tx.type === "income";
      const sign = isIncome ? "+" : "-";

      const li = document.createElement("li");
      li.className = "tx-row";
      li.innerHTML = `
        <div class="tx-info">
          <span class="tx-desc">${escapeHtml(tx.description)}</span>
          <div class="tx-meta">
            <span class="tx-cat-pill">
              <span class="cat-dot" style="background:${cat.color}"></span>
              ${escapeHtml(cat.name)}
            </span>
            <span>${escapeHtml(tx.date)}</span>
          </div>
        </div>
        <div class="tx-right">
          <span class="tx-amount ${isIncome ? "positive" : "negative"}">${sign}${formatCurrency(tx.amount)}</span>
          <button type="button" class="tx-delete" title="Delete transaction" aria-label="Delete ${escapeHtml(tx.description)}">&times;</button>
        </div>
      `;

      li.querySelector(".tx-delete").addEventListener("click", () => {
        state.transactions = state.transactions.filter((item) => item.id !== tx.id);
        saveState();
        render();
      });

      transactionList.appendChild(li);
    }
  }

  function render() {
    const monthTxs = getMonthTransactions();
    renderSummary(monthTxs);
    renderCategoryBudgets(monthTxs);
    renderSpendingChart(monthTxs);
    renderTransactions(monthTxs);
  }

  function loadSampleData() {
    const m = selectedMonth;
    const sample = [
      { id: crypto.randomUUID(), type: "income", amount: 4200, category: "salary", description: "Monthly Paycheck", date: `${m}-01`, createdAt: Date.now() - 8000 },
      { id: crypto.randomUUID(), type: "income", amount: 650, category: "freelance", description: "Design Consultation", date: `${m}-10`, createdAt: Date.now() - 7000 },
      { id: crypto.randomUUID(), type: "expense", amount: 1350, category: "housing", description: "Apartment Rent", date: `${m}-02`, createdAt: Date.now() - 6000 },
      { id: crypto.randomUUID(), type: "expense", amount: 184.5, category: "groceries", description: "Fresh Market Groceries", date: `${m}-04`, createdAt: Date.now() - 5000 },
      { id: crypto.randomUUID(), type: "expense", amount: 142.2, category: "utilities", description: "Electric & Internet", date: `${m}-06`, createdAt: Date.now() - 4000 },
      { id: crypto.randomUUID(), type: "expense", amount: 68.0, category: "dining", description: "Dinner with Friends", date: `${m}-08`, createdAt: Date.now() - 3000 },
      { id: crypto.randomUUID(), type: "expense", amount: 54.0, category: "transport", description: "Metro Pass & Fuel", date: `${m}-11`, createdAt: Date.now() - 2000 },
      { id: crypto.randomUUID(), type: "expense", amount: 45.99, category: "entertainment", description: "Streaming & Cinema", date: `${m}-13`, createdAt: Date.now() - 1000 },
    ];

    state.transactions = [...sample, ...state.transactions.filter((t) => !t.date.startsWith(m))];
    saveState();
    render();
  }

  function exportCsv() {
    const monthTxs = getMonthTransactions();
    if (monthTxs.length === 0) {
      alert("No transactions to export for the selected month.");
      return;
    }

    const headers = ["Date", "Type", "Category", "Description", "Amount"];
    const rows = monthTxs.map((tx) => {
      const catName = (CATEGORY_MAP[tx.category] || { name: tx.category }).name;
      const safeDesc = `"${tx.description.replace(/"/g, '""')}"`;
      return [tx.date, tx.type, catName, safeDesc, tx.amount.toFixed(2)].join(",");
    });

    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ledgerly-${selectedMonth}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  // Event listeners
  typeRadios.forEach((radio) => {
    radio.addEventListener("change", () => {
      populateFormCategories(getSelectedType());
    });
  });

  txForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const amount = parseFloat(txAmount.value);
    if (!Number.isFinite(amount) || amount <= 0) return;

    const newTx = {
      id: crypto.randomUUID(),
      type: getSelectedType(),
      amount: Math.round(amount * 100) / 100,
      category: txCategory.value,
      description: txDescription.value.trim(),
      date: txDate.value,
      createdAt: Date.now(),
    };

    state.transactions.push(newTx);
    saveState();

    // Switch view to the transaction's month so the user sees it immediately
    const txMonth = newTx.date.slice(0, 7);
    if (txMonth !== selectedMonth) {
      selectedMonth = txMonth;
      monthFilter.value = selectedMonth;
    }

    txAmount.value = "";
    txDescription.value = "";
    render();
  });

  monthFilter.addEventListener("change", () => {
    if (monthFilter.value) {
      selectedMonth = monthFilter.value;
      render();
    }
  });

  searchInput.addEventListener("input", render);
  typeFilter.addEventListener("change", render);
  categoryFilter.addEventListener("change", render);

  loadSampleBtn.addEventListener("click", loadSampleData);
  exportCsvBtn.addEventListener("click", exportCsv);
  clearDataBtn.addEventListener("click", () => {
    if (confirm("Clear all transactions and reset category limits?")) {
      state = { transactions: [], budgets: { ...DEFAULT_BUDGETS } };
      saveState();
      render();
    }
  });

  // Initialize
  monthFilter.value = selectedMonth;
  txDate.value = getTodayDate();
  populateFormCategories(getSelectedType());
  populateFilterCategories();
  render();

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();

