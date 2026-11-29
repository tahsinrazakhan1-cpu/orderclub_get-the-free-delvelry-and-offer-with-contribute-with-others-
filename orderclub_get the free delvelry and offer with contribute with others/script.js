// Target order amount in rupees (change this value to update the goal)
const TARGET_AMOUNT = 1000;

// Holds all cart items as objects: { id, member, name, price, quantity }
const items = [];
let nextId = 1;

// DOM elements
const itemForm = document.getElementById("item-form");
const memberInput = document.getElementById("member-name");
const itemNameInput = document.getElementById("item-name");
const priceInput = document.getElementById("item-price");
const quantityInput = document.getElementById("item-quantity");
const errorMessage = document.getElementById("error-message");
const itemList = document.getElementById("item-list");
const totalAmountSpan = document.getElementById("total-amount");
const progressFill = document.getElementById("progress-fill");
const targetMessage = document.getElementById("target-message");
const memberSummaryList = document.getElementById("member-summary");

// Formats a number cleanly (no trailing .00 for whole numbers)
function formatAmount(amount) {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

// Validates form values and returns an error string, or "" if everything is valid
function validateInputs(member, name, price, quantity) {
  if (!member || !name) {
    return "Please enter both a member name and an item name.";
  }
  if (isNaN(price) || price <= 0) {
    return "Price must be greater than 0.";
  }
  if (isNaN(quantity) || quantity < 1) {
    return "Quantity must be at least 1.";
  }
  return "";
}

// Adds a new item object to the items array
function addItem(member, name, price, quantity) {
  items.push({
    id: nextId++,
    member: member,
    name: name,
    price: price,
    quantity: quantity,
  });
}

// Removes an item from the items array by its unique id and re-renders
function removeItem(id) {
  const index = items.findIndex((item) => item.id === id);
  if (index !== -1) {
    items.splice(index, 1);
    render();
  }
}

// Handles form submission: validates input, adds the item, resets fields, and renders
function handleFormSubmit(event) {
  event.preventDefault();

  const member = memberInput.value.trim();
  const name = itemNameInput.value.trim();
  const price = parseFloat(priceInput.value);
  const quantity = parseInt(quantityInput.value, 10);

  const error = validateInputs(member, name, price, quantity);
  if (error) {
    errorMessage.textContent = error;
    return;
  }

  errorMessage.textContent = "";
  addItem(member, name, price, quantity);

  itemForm.reset();
  quantityInput.value = "1";
  memberInput.focus();

  render();
}

// Redraws the item list, combined total, progress bar, target message, and member summary
function render() {
  // 1. Render the list of items
  itemList.innerHTML = "";
  if (items.length === 0) {
    const emptyItem = document.createElement("li");
    emptyItem.className = "empty-text";
    emptyItem.textContent = "No items added yet.";
    itemList.appendChild(emptyItem);
  } else {
    items.forEach((item) => {
      const lineTotal = item.price * item.quantity;

      const li = document.createElement("li");
      li.className = "item-row";

      const info = document.createElement("span");
      info.textContent = `${item.member} — ${item.name} (Qty: ${item.quantity} × ₹${formatAmount(item.price)}) = ₹${formatAmount(lineTotal)}`;

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "remove-btn";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => removeItem(item.id));

      li.appendChild(info);
      li.appendChild(removeBtn);
      itemList.appendChild(li);
    });
  }

  // 2. Calculate combined total and member subtotals
  let total = 0;
  const memberTotals = {};

  items.forEach((item) => {
    const lineTotal = item.price * item.quantity;
    total += lineTotal;

    if (!memberTotals[item.member]) {
      memberTotals[item.member] = 0;
    }
    memberTotals[item.member] += lineTotal;
  });

  // 3. Update total and progress bar
  totalAmountSpan.textContent = formatAmount(total);

  const progressPercent = Math.min((total / TARGET_AMOUNT) * 100, 100);
  progressFill.style.width = `${progressPercent}%`;

  if (total < TARGET_AMOUNT) {
    const remaining = TARGET_AMOUNT - total;
    targetMessage.textContent = `₹${formatAmount(remaining)} remaining to reach total amount that leader will add .`;
  } else {
    targetMessage.textContent = "Target reached!";
  }

  // 4. Render member subtotals
  memberSummaryList.innerHTML = "";
  const memberNames = Object.keys(memberTotals);

  if (memberNames.length === 0) {
    const emptySummary = document.createElement("li");
    emptySummary.className = "empty-text";
    emptySummary.textContent = "No member totals yet.";
    memberSummaryList.appendChild(emptySummary);
  } else {
    memberNames.forEach((member) => {
      const li = document.createElement("li");
      li.className = "summary-row";

      const nameSpan = document.createElement("span");
      nameSpan.textContent = member;

      const subtotalSpan = document.createElement("strong");
      subtotalSpan.textContent = `₹${formatAmount(memberTotals[member])}`;

      li.appendChild(nameSpan);
      li.appendChild(subtotalSpan);
      memberSummaryList.appendChild(li);
    });
  }
}

itemForm.addEventListener("submit", handleFormSubmit);

// Initial render on page load
render();
