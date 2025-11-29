const inputBox = document.getElementById('inputBox');
const keyLog = document.getElementById('keyLog');
 
inputBox.addEventListener('keydown', function(event) {
const p = document.createElement('p');
 if (event.key === 'Enter') {
    p.style.color = 'blue';
    p.textContent = 'You pressed: Enter';
  } else {
    p.style.color = 'black';
    p.textContent = 'You pressed: ' + event.key;
  }
  keyLog.appendChild(p);
});

const form = document.querySelector("form");
const inputs = document.querySelectorAll("input");
const msg = document.querySelector("p");
 
form.addEventListener("submit", (e) => {
  e.preventDefault();
 
 
  msg.textContent = "";
  msg.removeAttribute("class");
 
 
  const data = {};
  inputs.forEach((input) => {
    data[input.id] = input.value.trim();
  });
 
  const hasEmpty = Object.values(data).some((v) => v === "");
  if (hasEmpty) {
    msg.textContent = "Please fill in all fields!";
    msg.classList.add("error");
    msg.style.color = "red";
    return;
  }
 
  if (data.password !== data["confirm-password"]) {
    msg.textContent = "Passwords do not match, please try again.";
    msg.classList.add("error");
    msg.style.color = "red";
    return;
  }
 
  msg.textContent = "Account created successfully!";
  msg.classList.add("success");
  msg.style.color = "green";
 
  });