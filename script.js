const form = document.getElementById("info-form");
const submitBtn = document.getElementById("submit-btn");
const formStatus = document.getElementById("form-status");
const successPanel = document.getElementById("success-panel");
const resetBtn = document.getElementById("reset-btn");
const togglePasswordBtn = document.getElementById("toggle-password");
const passwordInput = document.getElementById("password");

/**
 * Parse DD/MM/YYYY (or YYYY-MM-DD) into a local midnight Date.
 * Returns null if the string is malformed or not a real calendar date.
 */
function parseDateOfBirth(value) {
  const trimmed = value.trim();
  let year;
  let month;
  let day;

  const dmyMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);

  if (dmyMatch) {
    day = Number(dmyMatch[1]);
    month = Number(dmyMatch[2]);
    year = Number(dmyMatch[3]);
  } else if (ymdMatch) {
    year = Number(ymdMatch[1]);
    month = Number(ymdMatch[2]);
    day = Number(ymdMatch[3]);
  } else {
    return null;
  }

  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

const fields = [
  {
    id: "fullName",
    label: "Full Name",
    validate: (value) => (value.trim().length >= 2 ? "" : "Please enter your full name."),
  },
  {
    id: "dob",
    label: "Date of Birth",
    validate: (value) => {
      if (!value.trim()) return "Please enter your date of birth (DD/MM/YYYY).";
      const selected = parseDateOfBirth(value);
      if (!selected) return "Please enter a valid date in DD/MM/YYYY format.";
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (selected > today) return "Date of birth cannot be in the future.";
      return "";
    },
  },
  {
    id: "phone",
    label: "Phone Number",
    validate: (value) => {
      const trimmed = value.trim();
      if (!trimmed) {
        return "Please enter a valid phone number (7 to 15 digits).";
      }
      const prefix = document.getElementById("phone-prefix")?.value || "";
      const fullPhone = trimmed.startsWith("+") ? trimmed : `${prefix}${trimmed}`;
      const cleaned = fullPhone.replace(/[\s\-().]/g, "");
      if (!/^\+?\d{7,15}$/.test(cleaned)) {
        return "Please enter a valid phone number (7 to 15 digits).";
      }
      return "";
    },
  },
  {
    id: "email",
    label: "Email",
    validate: (value) => {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
        return "Please enter a valid email address.";
      }
      return "";
    },
  },
  {
    id: "address",
    label: "Address",
    validate: (value) => (value.trim().length >= 5 ? "" : "Please enter your full address."),
  },
  {
    id: "school",
    label: "School",
    validate: (value) => (value.trim().length >= 2 ? "" : "Please enter your Reason for Loan."),
  },
  {
    id: "age",
    label: "Age",
    validate: (value) => {
      const age = Number(value);
      if (!value || !Number.isInteger(age) || age < 0 || age > 1200) {
        return "Please enter Number of Dependents";
      }
      return "";
    },
  },
  {
    id: "sex",
    label: "Sex",
    validate: (value) => (value.trim().length >= 2 ? "" : "Please enter a valid loan amount."),
  },
  {
    id: "username",
    label: "Username",
    // Username is required with no character or length restrictions.
    validate: (value) => (value.trim().length > 0 ? "" : "Please enter your username."),
  },
  {
    id: "password",
    label: "Password",
    validate: (value) => (value.length > 0 ? "" : "Please enter your password."),
  },
  {
    id: "confirmInfo",
    label: "Confirmation",
    validate: (_value, input) =>
      input.checked ? "" : "Please confirm that your information is accurate.",
  },
];

function setFormStatus(message) {
  formStatus.textContent = message;
  formStatus.hidden = !message;
}

function setFieldError(fieldId, message) {
  const input = document.getElementById(fieldId);
  const errorEl = document.getElementById(`${fieldId}-error`);
  if (!input || !errorEl) return;
  errorEl.textContent = message;
  input.classList.toggle("invalid", Boolean(message));
}

function validateField(fieldConfig) {
  const input = document.getElementById(fieldConfig.id);
  const message = fieldConfig.validate(input.value, input);
  setFieldError(fieldConfig.id, message);
  return !message;
}

function validateForm() {
  const results = fields.map(validateField);
  const valid = results.every(Boolean);

  if (!valid) {
    const firstInvalid = form.querySelector(".invalid");
    if (firstInvalid) firstInvalid.focus();
  }
  return valid;
}

function bindPasswordToggle(inputEl, buttonEl, labelName) {
  buttonEl.addEventListener("click", () => {
    const isHidden = inputEl.type === "password";
    inputEl.type = isHidden ? "text" : "password";
    buttonEl.textContent = isHidden ? "Hide" : "Show";
    buttonEl.setAttribute("aria-label", `${isHidden ? "Hide" : "Show"} ${labelName}`);
  });
}

bindPasswordToggle(passwordInput, togglePasswordBtn, "password");

fields.forEach((fieldConfig) => {
  const input = document.getElementById(fieldConfig.id);
  const isDiscrete = input.tagName === "SELECT" || input.type === "checkbox";
  const eventType = isDiscrete ? "change" : "input";

  input.addEventListener("blur", () => validateField(fieldConfig));
  input.addEventListener(eventType, () => {
    setFormStatus("");
    if (input.classList.contains("invalid") || isDiscrete) {
      validateField(fieldConfig);
    }
  });
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setFormStatus("");

  if (!validateForm()) return;

  const rawPhone = document.getElementById("phone").value.trim();
  const phonePrefix = document.getElementById("phone-prefix")?.value || "";
  const fullPhone = rawPhone.startsWith("+")
    ? rawPhone
    : `${phonePrefix} ${rawPhone}`.trim();

  const payload = {
    fullName: document.getElementById("fullName").value.trim(),
    dob: document.getElementById("dob").value.trim(),
    phone: fullPhone,
    email: document.getElementById("email").value.trim(),
    address: document.getElementById("address").value.trim(),
    school: document.getElementById("school").value.trim(),
    age: Number(document.getElementById("age").value),
    sex: document.getElementById("sex").value,
    username: document.getElementById("username").value.trim(),
    password: passwordInput.value,
  };

  submitBtn.disabled = true;
  submitBtn.textContent = "Submitting...";

  try {
    const isLocalHost = ["localhost", "127.0.0.1"].includes(
      window.location.hostname
    );
    const localBackendUrl = `http://${window.location.hostname || "localhost"}:3000/api/register`;
    // Deployed sites (e.g. Vercel) always call /api/register on the same origin.
    // Opening index.html directly via file:// falls back to the local Node server.
    const primaryUrl =
      window.location.protocol === "file:" ? localBackendUrl : "/api/register";

    let response = await fetch(primaryUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    // If served locally by a static dev server (e.g. VS Code Live Server), retry against the Node backend on port 3000.
    if (response.status === 405 && isLocalHost && primaryUrl !== localBackendUrl) {
      try {
        response = await fetch(localBackendUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } catch {
        setFormStatus(
          "This page is running on a static server (405). Start the backend with 'npm start' and open http://localhost:3000."
        );
        return;
      }
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (data.field) {
        const targetEl = document.getElementById(data.field);
        if (targetEl) {
          setFieldError(data.field, data.error || "Invalid value.");
          targetEl.focus();
          return;
        }
      }
      setFormStatus(data.error || "Unable to complete registration. Please try again.");
      return;
    }

    form.hidden = true;
    successPanel.hidden = false;
  } catch {
    setFormStatus("Could not reach the server. Please make sure the backend is running.");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Submit";
  }
});

resetBtn.addEventListener("click", () => {
  form.reset();
  passwordInput.type = "password";
  togglePasswordBtn.textContent = "Show";
  togglePasswordBtn.setAttribute("aria-label", "Show password");
  setFormStatus("");

  function bindPasswordToggle(inputEl, buttonEl, labelName) {
    buttonEl.addEventListener("click", () => {
      const isHidden = inputEl.type === "password";
      inputEl.type = isHidden ? "text" : "password";
      buttonEl.textContent = isHidden ? "Hide" : "Show";
      buttonEl.setAttribute("aria-label", `${isHidden ? "Hide" : "Show"} ${labelName}`);
    });
  }

  bindPasswordToggle(passwordInput, togglePasswordBtn, "password");

  fields.forEach((fieldConfig) => {
    setFieldError(fieldConfig.id, "");
  });
  successPanel.hidden = true;
  form.hidden = false;
  document.getElementById("fullName").focus();
});
