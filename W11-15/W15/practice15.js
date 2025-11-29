import Keycloak from "https://cdn.jsdelivr.net/npm/keycloak-js@26.2.1/+esm";

// TODO: ตรวจสอบ Team Code
const TEAM_CODE = "tt3";
const BASE_API_URL = `https://bscit.sit.kmutt.ac.th/intproj25/${TEAM_CODE}/itb-ecors/api/v1`;
const KEYCLOAK_URL = "https://bscit.sit.kmutt.ac.th/intproj25/ft/keycloak/";

// --- DOM Elements ---
const fullnameSpan = document.getElementById("ecors-fullname");
const signOutBtn = document.getElementById("ecors-button-signout");
const statusEl = document.getElementById("ecors-declared-plan");
const declareForm = document.getElementById("declare-form");
const majorSelect = document.getElementById("ecors-dropdown-plan");

// Buttons
const declareBtn = document.getElementById("ecors-button-declare");
const changeBtn = document.getElementById("ecors-button-change");
const cancelBtn = document.getElementById("ecors-button-cancel");
const actionButtonsDiv = document.getElementById("action-buttons");

// Dialogs
const dialog = document.getElementById("ecors-dialog");
const dialogMessage = document.getElementById("ecors-dialog-message");
const dialogBtn = document.getElementById("ecors-button-dialog");

const confirmDialog = document.getElementById("ecors-confirm-dialog");
const confirmMessage = document.getElementById("ecors-confirm-message");
const confirmCancelBtn = document.getElementById("ecors-button-confirm-cancel");
const confirmKeepBtn = document.getElementById("ecors-button-keep");

// --- NEW PBI-11 DOM Elements ---
const currentMessageSpan = document.querySelector(
  '[data-cy="current-message"]'
);
const currentPeriodSpan = document.querySelector('[data-cy="current-period"]');
const nextMessageSpan = document.querySelector('[data-cy="next-message"]');
const nextPeriodSpan = document.querySelector('[data-cy="next-period"]');
// ------------------------------

// --- Global State ---
let allPlans = [];
let studentId = null;
let currentDeclaration = null;
let isReservationOpen = false; // Tracks if the current time is inside an active period

// ----------------- Helper Functions -----------------

/* Update dialog behavior to handle PBI-11 403 error (Reload page) */
function showDialog(message, is403 = false) {
  dialogMessage.textContent = message;
  // Use dataset to store the 403 status for the dialog button handler
  dialogMessage.dataset.is403 = is403 ? "true" : "false";
  dialog.showModal();
}

/* Update dialog button handler: Reload if it was a 403 error */
dialogBtn.addEventListener("click", () => {
  if (dialogMessage.dataset.is403 === "true") {
    window.location.reload();
  } else {
    dialog.close();
  }
});
dialog.addEventListener("cancel", () => {
  if (dialogMessage.dataset.is403 === "true") {
    window.location.reload();
  } else {
    dialog.close();
  }
});

const closeConfirmDialog = () => {
  confirmDialog.close();
  confirmMessage.textContent = "";
};

confirmKeepBtn.addEventListener("click", closeConfirmDialog);
confirmDialog.addEventListener("cancel", closeConfirmDialog);

/* NEW: Helper to format reservation period dates (DD/MM/YYYY HH:MM) */
function formatLocalReservationDate(dateString) {
  if (!dateString) return "";
  const d = new Date(dateString); // Format: DD/MM/YYYY HH:MM (TZ) - based on slide examples, seconds are omitted
  const datePart = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
  const timePart = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `${datePart}, ${timePart} (${timeZone})`;
}

function formatLocalDate(dateString) {
  if (!dateString) return "";
  const d = new Date(dateString);
  const datePart = new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
  const timePart = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `${datePart}, ${timePart} (${timeZone})`;
}

/* NEW: Function to control the visibility/state of action buttons (PBI-11 Req 6.2) */
function updateActionButtons() {
  const isDeclared =
    currentDeclaration && currentDeclaration.status === "DECLARED";
  const isCancelled =
    currentDeclaration && currentDeclaration.status === "CANCELLED";

  if (isReservationOpen) {
    // Reservation is OPEN: Show buttons based on declaration status
    if (isDeclared) {
      declareBtn.style.display = "none";
      actionButtonsDiv.style.display = "block"; // Show Change/Cancel
    } else if (!currentDeclaration || isCancelled) {
      declareBtn.style.display = "inline-block"; // Show Declare
      actionButtonsDiv.style.display = "none";
    } else {
      // Should not happen, but safe fallback
      declareBtn.style.display = "none";
      actionButtonsDiv.style.display = "none";
    }
  } else {
    // Reservation is CLOSED: Hide all action buttons (Req 6.2)
    declareBtn.style.display = "none";
    actionButtonsDiv.style.display = "none";
  }

  // Re-evaluate button disabled state (still needed for Change/Declare)
  declareBtn.disabled = !majorSelect.value;

  if (isDeclared) {
    // Change button logic
    const selectedValue = majorSelect.value;
    const currentPlanId = currentDeclaration.planId;
    changeBtn.disabled =
      !selectedValue || parseInt(selectedValue) === currentPlanId;
  }
}

function updateStatusUI(declarationData) {
  currentDeclaration = declarationData; // Reset dropdown if cancelled or null

  if (!declarationData || declarationData.status === "CANCELLED") {
    majorSelect.value = "";
  }

  if (declarationData && declarationData.status === "DECLARED") {
    // --- STATE: DECLARED ---
    const plan = allPlans.find((p) => p.id === declarationData.planId);
    const dateStr = formatLocalDate(declarationData.updatedAt);
    statusEl.textContent = `Declared ${
      plan ? plan.planCode + " - " + plan.nameEng : "Unknown"
    } plan on ${dateStr}`;
    statusEl.classList.remove("not-declared");

    majorSelect.value = declarationData.planId;
  } else if (declarationData && declarationData.status === "CANCELLED") {
    // --- STATE: CANCELLED ---
    const plan = allPlans.find((p) => p.id === declarationData.planId);
    const dateStr = formatLocalDate(declarationData.updatedAt);

    statusEl.textContent = `Cancelled ${
      plan ? plan.planCode + " - " + plan.nameEng : "Unknown"
    } plan on ${dateStr}`;
    statusEl.classList.add("not-declared");
    majorSelect.value = "";
  } else {
    // --- STATE: NOT DECLARED ---
    statusEl.textContent = "Not Declared";
    statusEl.classList.add("not-declared");
    majorSelect.value = "";
  }

  // Manage button visibility based on PBI-11 rules
  updateActionButtons();
}

// ----------------- API Functions -----------------

/* NEW: Load reservation periods (PBI-11 Req 6.1) */
async function loadReservationPeriods() {
  try {
    const res = await fetch(`${BASE_API_URL}/reservation-periods`);
    if (!res.ok) throw new Error("Failed to load reservation periods");
    const data = await res.json();

    const { currentPeriod, nextPeriod } = data;

    // 1. Update isReservationOpen state
    isReservationOpen = !!currentPeriod; // True if currentPeriod is not null

    // 2. Update UI for Current Period
    if (currentPeriod) {
      // "Reservation is open"
      currentMessageSpan.textContent = "Reservation is open";
      const start = formatLocalReservationDate(currentPeriod.startDateTime);
      const end = formatLocalReservationDate(currentPeriod.endDateTime);
      currentPeriodSpan.textContent = `Period: ${start} - ${end}`;
    } else {
      // "Reservation is closed"
      currentMessageSpan.textContent = "Reservation is closed";
      currentPeriodSpan.textContent = "";
    }

    // 3. Update UI for Next Period
    if (nextPeriod) {
      // "Next reservation period: ..."
      nextMessageSpan.textContent = "Next reservation period:";
      const start = formatLocalReservationDate(nextPeriod.startDateTime);
      const end = formatLocalReservationDate(nextPeriod.endDateTime);
      nextPeriodSpan.textContent = `Period: ${start} - ${end}`;
    } else {
      // "There are no upcoming active reservation periods."
      nextMessageSpan.textContent =
        "There are no upcoming active reservation periods.";
      nextPeriodSpan.textContent = "";
    }
  } catch (err) {
    console.error("Error loading reservation periods:", err);
    currentMessageSpan.textContent = "Error loading reservation status.";
    nextMessageSpan.textContent = "";
    isReservationOpen = false;
  }
}

async function loadMajors() {
  try {
    const res = await fetch(`${BASE_API_URL}/study-plans`);
    if (!res.ok) throw new Error("Failed to load plans");
    const data = await res.json();
    allPlans = data;
    majorSelect.innerHTML = `<option value="" selected>-- Select Major --</option>`;
    data.forEach((plan) => {
      const option = document.createElement("option");
      option.value = plan.id;
      option.textContent = `${plan.planCode} - ${plan.nameEng}`;
      option.classList.add("ecors-plan-row");
      majorSelect.appendChild(option);
    });
  } catch (err) {
    console.error(err);
    showDialog("Could not load study plans.");
  }
}

async function checkDeclarationStatus() {
  try {
    const res = await fetch(
      `${BASE_API_URL}/students/${studentId}/declared-plan`
    );
    if (res.status === 200) {
      const data = await res.json();
      if (allPlans.length === 0) await loadMajors();
      updateStatusUI(data);
    } else {
      updateStatusUI(null);
    }
  } catch (err) {
    console.error(err);
    updateStatusUI(null);
  }
}

/* Updated handleDeclare to check for 403 error (PBI-11 Req 6.3) */
async function handleDeclare(planId) {
  try {
    const res = await fetch(
      `${BASE_API_URL}/students/${studentId}/declared-plan`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: parseInt(planId) }),
      }
    );

    if (res.status === 403) {
      const errData = await res.json();
      showDialog(
        errData.message ||
          "Cannot perform this action because the reservation period is currently closed.",
        true
      ); // is403 = true
      return;
    }

    if (res.status === 201) {
      const data = await res.json();
      updateStatusUI(data);
      showDialog("Declaration successful.");
    } else if (res.status === 409) {
      showDialog(
        "You may have declared study plan already. Please check again."
      );
      await checkDeclarationStatus();
    } else {
      showDialog("There is a problem. Please try again later.");
    }
  } catch (err) {
    showDialog("There is a problem. Please try again later.");
  }
}

/* Updated handleChange to check for 403 error (PBI-11 Req 6.3) */
async function handleChange(planId) {
  try {
    const res = await fetch(
      `${BASE_API_URL}/students/${studentId}/declared-plan`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: parseInt(planId) }),
      }
    );

    if (res.status === 403) {
      const errData = await res.json();
      showDialog(
        errData.message ||
          "Cannot perform this action because the reservation period is currently closed.",
        true
      ); // is403 = true
      return;
    }

    if (res.status === 200) {
      const data = await res.json();
      updateStatusUI(data);
      showDialog("Declaration updated.");
    } else if (res.status === 409) {
      const errData = await res.json();
      showDialog(
        errData.message ||
          "Cannot update the declared plan because it has been cancelled."
      );
      await checkDeclarationStatus();
    } else if (res.status === 404) {
      showDialog(`No declared plan found for student with id=${studentId}.`);
      updateStatusUI(null);
    } else {
      showDialog("There is a problem. Please try again later.");
    }
  } catch (err) {
    showDialog("There is a problem. Please try again later.");
  }
}

/* Updated handleCancel to check for 403 error (PBI-11 Req 6.3) */
async function handleCancel() {
  try {
    const res = await fetch(
      `${BASE_API_URL}/students/${studentId}/declared-plan`,
      {
        method: "DELETE",
      }
    );

    if (res.status === 403) {
      const errData = await res.json();
      showDialog(
        errData.message ||
          "Cannot perform this action because the reservation period is currently closed.",
        true
      ); // is403 = true
      return;
    }

    if (res.status === 200) {
      const data = await res.json();
      updateStatusUI(data);
      showDialog("Declaration cancelled.");
    } else if (res.status === 409) {
      const errData = await res.json();
      showDialog(
        errData.message ||
          "Cannot cancel the declared plan because it is already cancelled."
      );
      await checkDeclarationStatus();
    } else if (res.status === 404) {
      showDialog(`No declared plan found for student with id=${studentId}.`);
      updateStatusUI(null);
    } else {
      showDialog("There is a problem. Please try again later.");
    }
  } catch (err) {
    showDialog("There is a problem. Please try again later.");
  }
}

// ----------------- Initialization -----------------

document.addEventListener("DOMContentLoaded", async () => {
  declareBtn.disabled = true;
  changeBtn.disabled = true;

  majorSelect.addEventListener("change", () => {
    // Use the unified button control logic
    updateActionButtons();
  });

  declareForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (majorSelect.value) {
      await handleDeclare(majorSelect.value);
    }
  });

  changeBtn.addEventListener("click", async () => {
    if (majorSelect.value) {
      await handleChange(majorSelect.value);
    }
  });

  cancelBtn.addEventListener("click", () => {
    if (currentDeclaration) {
      const plan = allPlans.find((p) => p.id === currentDeclaration.planId);
      const dateStr = formatLocalDate(currentDeclaration.updatedAt);
      confirmMessage.textContent = `You have declared ${plan.planCode} - ${plan.nameEng} as your plan on ${dateStr}. Are you sure you want to cancel this declaration?`;
      confirmDialog.showModal();
    }
  }); // [FIX] Click Confirm Cancel

  confirmCancelBtn.addEventListener("click", async () => {
    closeConfirmDialog(); // Clear text and close
    await handleCancel();
  });

  const keycloak = new Keycloak({
    url: KEYCLOAK_URL,
    realm: "itb-ecors",
    clientId: `itb-ecors-${TEAM_CODE}`,
  });

  try {
    const authenticated = await keycloak.init({
      onLoad: "login-required",
      checkLoginIframe: false,
    });
    if (authenticated) {
      studentId = keycloak.tokenParsed.preferred_username;
      fullnameSpan.textContent = `Welcome, ${
        keycloak.tokenParsed.name || studentId
      }`;

      await loadMajors();
      /* NEW: Load reservation periods before checking declaration status */
      await loadReservationPeriods();
      await checkDeclarationStatus();

      // Final update to ensure buttons reflect both period status and declaration status
      updateActionButtons();

      signOutBtn.addEventListener("click", () => {
        keycloak.logout({
          redirectUri:
            window.location.origin + `/intproj25/${TEAM_CODE}/itb-ecors/`,
        });
      });
    }
  } catch (error) {
    console.error("Keycloak init failed", error);
    fullnameSpan.textContent = "Authentication Error";
  }
});