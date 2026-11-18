package com.example.fingerprintdemo.console.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fingerprintdemo.console.ConsoleCard
import com.example.fingerprintdemo.console.PrimaryButton
import com.example.fingerprintdemo.console.ScreenHeader
import com.example.fingerprintdemo.ui.theme.MintDark
import com.example.fingerprintdemo.ui.theme.Muted

@Composable
fun SignInScreen(
    busy: Boolean,
    onSignIn: (String, String) -> Unit,
    onSignUp: (String, String) -> Unit,
    onForgot: (String) -> Unit,
) {
    var creating by rememberSaveable { mutableStateOf(false) }
    var email by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    val canSubmit = !busy && email.contains('@') && password.length >= (if (creating) 8 else 1)

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScreenHeader(
            title = if (creating) "Create your developer account" else "Sign in",
            lede = "Same account as the AdaptiveAuth web console. Manage your apps, keys and sign-in activity from your phone.",
        )
        ConsoleCard {
            OutlinedTextField(
                email, { email = it.trim() },
                label = { Text("Email") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                password, { password = it },
                label = { Text(if (creating) "Password (8+ characters)" else "Password") },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                modifier = Modifier.fillMaxWidth(),
            )
            PrimaryButton(
                if (creating) "Create account" else "Sign in",
                modifier = Modifier.fillMaxWidth(),
                enabled = canSubmit,
            ) { if (creating) onSignUp(email, password) else onSignIn(email, password) }
            if (busy) CircularProgressIndicator(Modifier.align(Alignment.CenterHorizontally))
            if (!creating) {
                TextButton(onClick = { onForgot(email) }, enabled = !busy) { Text("Forgot password?") }
            }
        }
        TextButton(onClick = { creating = !creating; password = "" }, enabled = !busy) {
            Text(if (creating) "Already have an account? Sign in" else "New here? Create a developer account", color = MintDark)
        }
    }
}

@Composable
fun LockScreen(email: String?, busy: Boolean, onUnlock: () -> Unit, onSignOut: () -> Unit) {
    // Ask straight away when the screen opens; the button is there to retry
    LaunchedEffect(Unit) { onUnlock() }
    Column(
        Modifier.fillMaxSize().padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text("AdaptiveAuth is locked", fontWeight = FontWeight.SemiBold, fontSize = 20.sp)
        Text("Signed in as ${email.orEmpty()}", color = Muted, fontSize = 14.sp)
        if (busy) CircularProgressIndicator()
        PrimaryButton("Unlock", enabled = !busy, onClick = onUnlock)
        TextButton(onClick = onSignOut, enabled = !busy) { Text("Use another account") }
    }
}
