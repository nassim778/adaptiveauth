// Frontend Demo Integration Script

// Elements
const loginCard = document.getElementById("loginCard");
const challengeCard = document.getElementById("challengeCard");
const resultCard = document.getElementById("resultCard");
const loginBtn = document.getElementById("loginBtn");
const resetBtn = document.getElementById("resetBtn");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const latInput = document.getElementById("lat");
const lngInput = document.getElementById("lng");
const challengeMessage = document.getElementById("challengeMessage");
const decisionBadge = document.getElementById("decisionBadge");
const resultUserText = document.getElementById("resultUserText");
const tokenDisplay = document.getElementById("tokenDisplay");
const container = document.getElementById("adaptive-auth-container");

// Location Preset Buttons
document.querySelectorAll(".preset-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".preset-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    latInput.value = btn.dataset.lat;
    lngInput.value = btn.dataset.lng;
  });
});

// Login Handler
loginBtn.addEventListener("click", async () => {
  loginBtn.disabled = true;
  loginBtn.textContent = "Checking credentials & location...";

  const username = usernameInput.value.trim();
  const password = passwordInput.value;
  const lat = parseFloat(latInput.value);
  const lng = parseFloat(lngInput.value);

  try {
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username,
        password,
        location: (!isNaN(lat) && !isNaN(lng)) ? { lat, lng } : null,
      }),
    });

    const data = await res.json();
    loginBtn.disabled = false;
    loginBtn.textContent = "Log In";

    if (!res.ok) {
      alert(data.error || "Login request failed");
      return;
    }

    // 1. Same Location: Direct Allow
    if (data.status === "authenticated") {
      showAuthenticated({
        userId: data.userId,
        method: "none (trusted location)",
        token: "No step-up required (within 50 km tolerance radius)",
      });
      return;
    }

    // Initialize SDK
    window.YourSec.init({
      publicKey: data.publicKey,
      apiUrl: data.apiUrl,
    });

    loginCard.style.display = "none";
    challengeCard.style.display = "block";

    // 2. Factor not enrolled yet
    if (data.status === "enroll_required") {
      decisionBadge.textContent = "Setup Required";
      challengeMessage.className = "alert alert-info";
      challengeMessage.innerHTML = `<strong>First-time setup:</strong> ${data.message}`;

      window.YourSec.enroll({
        sessionId: data.sessionId,
        container: "#adaptive-auth-container",
        onDone: async (result) => {
          if (result.success && result.token) {
            // Complete login with issued token
            await verifyStepUpToken(result.token);
          } else {
            alert(result.error || "Enrollment could not be completed");
          }
        },
      });
      return;
    }

    // 3. Location Changed: Step-Up Challenge
    if (data.status === "step_up") {
      decisionBadge.textContent = "Risk Detected";
      challengeMessage.className = "alert alert-warning";
      const deltaInfo = data.distanceKm ? ` (${data.distanceKm} km away from last login)` : "";
      challengeMessage.innerHTML = `<strong>Adaptive Step-Up Triggered:</strong> Location changed${deltaInfo}. Second factor (${data.method}) required.`;

      window.YourSec.verify({
        sessionId: data.sessionId,
        container: "#adaptive-auth-container",
        location: { lat, lng },
        onSuccess: async (token) => {
          await verifyStepUpToken(token);
        },
        onFail: (reason) => {
          console.warn("Step-up failed:", reason);
        },
      });
    }
  } catch (err) {
    loginBtn.disabled = false;
    loginBtn.textContent = "Log In";
    alert(`Network error: ${err.message}`);
  }
});

// Verify token on developer backend
async function verifyStepUpToken(token) {
  try {
    const res = await fetch("/api/verify-step-up", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });

    const data = await res.json();
    if (data.status === "authenticated") {
      challengeCard.style.display = "none";
      showAuthenticated({
        userId: data.userId,
        method: data.method,
        token: token,
      });
    } else {
      alert(`Server verification rejected token: ${data.error}`);
    }
  } catch (err) {
    alert(`Verification error: ${err.message}`);
  }
}

function showAuthenticated({ userId, method, token }) {
  loginCard.style.display = "none";
  challengeCard.style.display = "none";
  resultCard.style.display = "block";

  resultUserText.innerHTML = `User <strong>${userId}</strong> authenticated via method: <code>${method}</code>`;
  tokenDisplay.textContent = token;
}

resetBtn.addEventListener("click", () => {
  resultCard.style.display = "none";
  challengeCard.style.display = "none";
  loginCard.style.display = "block";
  container.innerHTML = "";
});
