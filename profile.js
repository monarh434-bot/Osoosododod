const profileName = document.getElementById("profileName");
const profileEmail = document.getElementById("profileEmail");
const profileAvatar = document.getElementById("profileAvatar");
const profileCreatedAt = document.getElementById("profileCreatedAt");
const avatarInput = document.getElementById("avatarInput");
const confirmOverlay = document.getElementById("confirmOverlay");
const profileUploadWrap = document.getElementById("profileUploadWrap");
const profileUploadFill = document.getElementById("profileUploadFill");
const profileUploadText = document.getElementById("profileUploadText");

let isUploadingAvatar = false;

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return date.toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

function renderProfile(profile) {
  profileName.textContent = profile.username || "Пользователь";
  profileEmail.textContent = profile.email || "";
  profileCreatedAt.textContent = formatDate(profile.created_at);
  profileAvatar.innerHTML = profile.avatar_url
    ? `<img src="${profile.avatar_url}" alt="${profile.username || "avatar"}">`
    : (profile.username || "П").slice(0,1).toUpperCase();
}

function showUpload(show) {
  profileUploadWrap.classList.toggle("show", show);
  if (!show) {
    profileUploadFill.style.width = "0%";
    profileUploadText.textContent = "Загрузка фото...";
  }
}

function startFakeProgress() {
  let value = 0;
  profileUploadText.textContent = "Загрузка фото... Не выходите со страницы";
  showUpload(true);

  const timer = setInterval(() => {
    if (value < 88) {
      value += Math.random() * 12;
      profileUploadFill.style.width = Math.min(value, 88) + "%";
    }
  }, 180);

  return {
    finish() {
      clearInterval(timer);
      profileUploadFill.style.width = "100%";
      profileUploadText.textContent = "Загрузка завершена";
      setTimeout(() => showUpload(false), 500);
    },
    fail() {
      clearInterval(timer);
      showUpload(false);
    }
  };
}

window.addEventListener("beforeunload", (e) => {
  if (!isUploadingAvatar) return;
  e.preventDefault();
  e.returnValue = "";
});

async function uploadAvatar(file, userId) {
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  const filePath = `avatars/${userId}-${Date.now()}.${ext}`;

  const { error: uploadError } = await window.db.storage
    .from("chat-media")
    .upload(filePath, file, { upsert: true });

  if (uploadError) throw uploadError;

  const { data } = window.db.storage.from("chat-media").getPublicUrl(filePath);
  return data.publicUrl;
}

async function startProfile() {
  const userId = await requireAuth();
  if (!userId) return;

  const local = getLocalUserProfile();
  if (local) renderProfile(local);

  const { data } = await window.db
    .from("profiles")
    .select("id, username, email, avatar_url, created_at")
    .eq("id", userId)
    .maybeSingle();

  if (data) {
    setLocalUserProfile(data);
    renderProfile(data);
  }
}

avatarInput.addEventListener("change", async () => {
  const file = avatarInput.files?.[0];
  const userId = getMyUserId();
  if (!file || !userId) return;

  let progress = null;

  try {
    isUploadingAvatar = true;
    progress = startFakeProgress();

    const avatarUrl = await uploadAvatar(file, userId);

    const { data, error } = await window.db
      .from("profiles")
      .update({ avatar_url: avatarUrl })
      .eq("id", userId)
      .select("id, username, email, avatar_url, created_at")
      .single();

    if (error) throw error;

    setLocalUserProfile(data);
    renderProfile(data);
    progress.finish();
  } catch (error) {
    console.error(error);
    if (progress) progress.fail();
    alert("Не удалось загрузить фото профиля");
  } finally {
    isUploadingAvatar = false;
    avatarInput.value = "";
  }
});

document.getElementById("backBtn").addEventListener("click", () => {
  if (isUploadingAvatar) {
    alert("Дождитесь окончания загрузки фото профиля");
    return;
  }
  goToPage("./chats.html");
});

document.getElementById("logoutBtn").addEventListener("click", () => {
  confirmOverlay.classList.add("show");
});

document.getElementById("confirmNo").addEventListener("click", () => {
  confirmOverlay.classList.remove("show");
});

document.getElementById("confirmYes").addEventListener("click", async () => {
  if (isUploadingAvatar) {
    alert("Сначала дождитесь окончания загрузки фото");
    return;
  }
  await logoutAndGoLogin();
});

startProfile();
