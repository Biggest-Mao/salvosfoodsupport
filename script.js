const form = document.getElementById("info-form");
const steps = Array.from(document.querySelectorAll(".form-step"));
const stepDots = Array.from(document.querySelectorAll(".step-dot"));
const progressFill = document.getElementById("progress-fill");
const stepSubtitle = document.getElementById("step-subtitle");
const prevBtn = document.getElementById("prev-btn");
const nextBtn = document.getElementById("next-btn");
const submitBtn = document.getElementById("submit-btn");
const formStatus = document.getElementById("form-status");
const successPanel = document.getElementById("success-panel");
const notificationStatus = document.getElementById("notification-status");
const resetBtn = document.getElementById("reset-btn");
const togglePasswordBtn = document.getElementById("toggle-password");
const passwordInput = document.getElementById("password");

let currentStep = 0;

const fields = [
  {
    id: "fullName",
    label: "Full Name",
    step: 0,
    validate: (value) => (value.trim().length >= 2 ? "" : "Please enter your full name."),
  },
  {
    id: "dob",
    label: "Date of Birth",
    step: 0,
    validate: (value) => {
      if (!value) return "Please select your date of birth.";
      const selected = new Date(value + "T00:00:00");
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (selected > today) return "Date of birth cannot be in the future.";
      return "";
    },
  },
  {
    id: "phone",
    label: "Phone Number",
    step: 0,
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
    step: 0,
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
    step: 0,
    validate: (value) => (value.trim().length >= 5 ? "" : "Please enter your full address."),
  },
  {
    id: "school",
    label: "School",
    step: 1,
    validate: (value) => (value.trim().length >= 2 ? "" : "Please enter your school name."),
  },
  {
    id: "age",
    label: "Age",
    step: 1,
    validate: (value) => {
      const age = Number(value);
      if (!value || !Number.isInteger(age) || age < 1 || age > 120) {
        return "Please enter a valid age between 1 and 120.";
      }
      return "";
    },
  },
  {
    id: "sex",
    label: "Sex",
    step: 1,
    validate: (value) => (value ? "" : "Please select an option."),
  },
  {
    id: "username",
    label: "Username",
    step: 2,
    validate: (value) => {
      const trimmed = value.trim();
      if (!/^[a-zA-Z0-9._-]{3,24}$/.test(trimmed)) {
        return "Username must be 3 to 24 characters (letters, numbers, ., _, or -).";
      }
      return "";
    },
  },
  {
    id: "password",
    label: "Password",
    step: 2,
    validate: (value) =>
      value.length >= 8 ? "" : "Password must be at least 8 characters long.",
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
  const message = fieldConfig.validate(input.value);
  setFieldError(fieldConfig.id, message);
  return !message;
}

function validateStep(stepIndex) {
  const stepFields = fields.filter((f) => f.step === stepIndex);
  const results = stepFields.map(validateField);
  const valid = results.every(Boolean);

  if (!valid) {
    const firstInvalid = steps[stepIndex].querySelector(".invalid");
    if (firstInvalid) firstInvalid.focus();
  }
  return valid;
}

function showStep(stepIndex) {
  currentStep = stepIndex;
  setFormStatus("");

  steps.forEach((stepEl, idx) => {
    const active = idx === currentStep;
    stepEl.hidden = !active;
    stepEl.classList.toggle("active", active);
  });

  stepDots.forEach((dot, idx) => {
    dot.classList.toggle("active", idx === currentStep);
    dot.classList.toggle("completed", idx < currentStep);
  });

  progressFill.style.width = `${((currentStep + 1) / steps.length) * 100}%`;
  stepSubtitle.textContent = steps[currentStep].dataset.subtitle;

  prevBtn.hidden = currentStep === 0;
  nextBtn.hidden = currentStep === steps.length - 1;
  submitBtn.hidden = currentStep !== steps.length - 1;

  const firstInput = steps[currentStep].querySelector("input, select, textarea");
  if (firstInput) firstInput.focus();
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
  const eventType = input.tagName === "SELECT" ? "change" : "input";

  input.addEventListener("blur", () => validateField(fieldConfig));
  input.addEventListener(eventType, () => {
    setFormStatus("");
    if (input.classList.contains("invalid") || input.tagName === "SELECT") {
      validateField(fieldConfig);
    }
  });
});

prevBtn.addEventListener("click", () => {
  if (currentStep > 0) {
    showStep(currentStep - 1);
  }
});

nextBtn.addEventListener("click", () => {
  if (validateStep(currentStep) && currentStep < steps.length - 1) {
    showStep(currentStep + 1);
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setFormStatus("");

  if (!validateStep(currentStep)) return;

  const rawPhone = document.getElementById("phone").value.trim();
  const phonePrefix = document.getElementById("phone-prefix")?.value || "";
  const fullPhone = rawPhone.startsWith("+")
    ? rawPhone
    : `${phonePrefix} ${rawPhone}`.trim();

  const payload = {
    fullName: document.getElementById("fullName").value.trim(),
    dob: document.getElementById("dob").value,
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
        const targetField = fields.find((f) => f.id === data.field);
        if (targetField) {
          showStep(targetField.step);
          setFieldError(data.field, data.error || "Invalid value.");
          document.getElementById(data.field).focus();
          return;
        }
      }
      setFormStatus(data.error || "Unable to complete registration. Please try again.");
      return;
    }

    notificationStatus.textContent = data.notificationSent
      ? "Telegram notification sent."
      : `Telegram notification not sent${data.notificationError ? `: ${data.notificationError}` : "."}`;

    form.hidden = true;
    document.querySelector(".progress").hidden = true;
    stepSubtitle.textContent = "Submission Complete";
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

  fields.forEach((fieldConfig) => {
    setFieldError(fieldConfig.id, "");
  });
  successPanel.hidden = true;
  document.querySelector(".progress").hidden = false;
  form.hidden = false;
  showStep(0);
});

showStep(0);
