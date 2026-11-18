package tn.isg.portal.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import tn.isg.portal.UiState

@Composable
fun SignupScreen(
    state: UiState,
    onSignup: (studentId: String, name: String, email: String, password: String) -> Unit,
    onBackToLogin: () -> Unit,
) {
    var name by rememberSaveable { mutableStateOf("") }
    var studentId by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var confirm by rememberSaveable { mutableStateOf("") }

    // Same rules as the server, so mistakes show up before submitting
    val idOk = studentId.length == 8
    val emailOk = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$").matches(email.trim())
    val passwordOk = password.length >= 8
    val confirmOk = confirm == password
    val formOk = name.trim().length >= 3 && idOk && emailOk && passwordOk && confirmOk

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding()) {
        BrandHeader("Create your account", "Then choose fingerprint, face or a drawing to protect it.")

        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            state.error?.let { Banner(it, error = true) }

            OutlinedTextField(
                value = name, onValueChange = { name = it.take(60) },
                label = { Text("Full name") }, singleLine = true,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Next),
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = studentId, onValueChange = { studentId = it.filter(Char::isDigit).take(8) },
                label = { Text("Student ID") }, singleLine = true,
                supportingText = { Text("8 digits, as on your student card") },
                isError = studentId.isNotEmpty() && !idOk,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Next),
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = email, onValueChange = { email = it.take(100) },
                label = { Text("Email") }, singleLine = true,
                isError = email.isNotEmpty() && !emailOk,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = password, onValueChange = { password = it.take(128) },
                label = { Text("Password") }, singleLine = true,
                supportingText = { Text("At least 8 characters") },
                isError = password.isNotEmpty() && !passwordOk,
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Next),
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = confirm, onValueChange = { confirm = it.take(128) },
                label = { Text("Confirm password") }, singleLine = true,
                isError = confirm.isNotEmpty() && !confirmOk,
                supportingText = { if (confirm.isNotEmpty() && !confirmOk) Text("Passwords don't match") },
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                modifier = Modifier.fillMaxWidth(),
            )

            Button(
                onClick = { onSignup(studentId, name, email, password) },
                enabled = formOk && !state.busy,
                modifier = Modifier.fillMaxWidth().height(52.dp),
            ) {
                if (state.busy) CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
                else Text("Create account")
            }
            TextButton(onClick = onBackToLogin, enabled = !state.busy, modifier = Modifier.align(Alignment.CenterHorizontally)) {
                Text("I already have an account")
            }
        }
    }
}
