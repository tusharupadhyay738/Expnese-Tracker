const authScreen = document.getElementById("auth-screen");
const appScreen = document.getElementById("app-screen");
const authForm = document.getElementById("auth-form");
const authError = document.getElementById("auth-error");
const userEmailEl = document.getElementById("user-email");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const loginButton = document.getElementById("login-btn");
const signupButton = document.getElementById("signup-btn");
const logoutButton = document.getElementById("logout-btn");

function setAuthBusy(busy) {
  loginButton.disabled = busy;
  signupButton.disabled = busy;
}

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!auth || !db || loginButton.disabled) return;

  const email = emailInput.value.trim();
  const password = passwordInput.value;
  setAuthBusy(true);
  authError.textContent = "";
  try {
    if (event.submitter === signupButton) {
      await auth.createUserWithEmailAndPassword(email, password);
    } else {
      await auth.signInWithEmailAndPassword(email, password);
    }
  } catch (error) {
    authError.textContent = error.code === "auth/invalid-credential"
      ? "The email or password is incorrect."
      : error.message;
  } finally {
    setAuthBusy(false);
  }
});

if (auth && db) {
  setAuthBusy(true);
  logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;
    try {
      await auth.signOut();
    } catch (error) {
      showDataError(`Could not log out: ${error.message}`);
    } finally {
      logoutButton.disabled = false;
    }
  });

  auth.onAuthStateChanged((user) => {
    authScreen.classList.toggle("hidden", Boolean(user));
    appScreen.classList.toggle("hidden", !user);
    userEmailEl.textContent = user?.email ?? "";
    passwordInput.value = "";
    authError.textContent = "";
    setAuthBusy(false);

    if (user) {
      loadTransactions(user.uid);
    } else {
      emailInput.value = "";
      clearTransactions();
    }
  });
} else {
  setAuthBusy(true);
  authError.textContent = "Could not load Firebase. Check your internet connection and reload the page.";
}
