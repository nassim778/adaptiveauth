package com.example.fingerprintdemo.console.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Key
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fingerprintdemo.console.BrandMark
import com.example.fingerprintdemo.console.ConsoleCard
import com.example.fingerprintdemo.console.PrimaryButton
import com.example.fingerprintdemo.ui.theme.HeroBrush
import com.example.fingerprintdemo.ui.theme.Ink
import com.example.fingerprintdemo.ui.theme.Mint
import com.example.fingerprintdemo.ui.theme.MintDark
import com.example.fingerprintdemo.ui.theme.MintSoft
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
        Hero(
            title = if (creating) "Create your developer account" else "Welcome back",
            lede = "Same account as the web console. Manage your apps, keys and sign-in activity from your phone.",
        )
        ConsoleCard {
            Text(if (creating) "New account" else "Sign in", style = MaterialTheme.typography.titleMedium, color = Ink)
            OutlinedTextField(
                email, { email = it.trim() },
                label = { Text("Email") },
                leadingIcon = { Icon(Icons.Outlined.Email, contentDescription = null) },
                singleLine = true,
                shape = MaterialTheme.shapes.medium,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                password, { password = it },
                label = { Text(if (creating) "Password (8+ characters)" else "Password") },
                leadingIcon = { Icon(Icons.Outlined.Lock, contentDescription = null) },
                singleLine = true,
                shape = MaterialTheme.shapes.medium,
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                modifier = Modifier.fillMaxWidth(),
            )
            PrimaryButton(
                if (creating) "Create account" else "Sign in",
                modifier = Modifier.fillMaxWidth(),
                enabled = canSubmit,
            ) { if (creating) onSignUp(email, password) else onSignIn(email, password) }
            if (busy) CircularProgressIndicator(Modifier.align(Alignment.CenterHorizontally), color = MintDark)
            if (!creating) {
                TextButton(onClick = { onForgot(email) }, enabled = !busy) { Text("Forgot password?", color = MintDark) }
            }
        }
        TextButton(onClick = { creating = !creating; password = "" }, enabled = !busy, modifier = Modifier.align(Alignment.CenterHorizontally)) {
            Text(if (creating) "Already have an account? Sign in" else "New here? Create a developer account", color = MintDark)
        }
    }
}

/** Dark branded card at the top of the sign-in screen. */
@Composable
private fun Hero(title: String, lede: String) {
    Box(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(24.dp))
            .background(HeroBrush),
    ) {
        Box(Modifier.size(160.dp).offset(x = 220.dp, y = (-50).dp).background(Mint.copy(alpha = 0.10f), CircleShape))
        Column(Modifier.padding(22.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                BrandMark(44.dp, tile = false)
                Text("AdaptiveAuth", color = Color.White, style = MaterialTheme.typography.titleLarge,
                    modifier = Modifier.padding(start = 10.dp))
            }
            Text(title, color = Color.White, style = MaterialTheme.typography.headlineSmall, modifier = Modifier.padding(top = 6.dp))
            Text(lede, color = Color.White.copy(alpha = 0.75f), fontSize = 14.sp, lineHeight = 20.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 4.dp)) {
                Feature(Icons.Outlined.Shield, "Risk-based")
                Feature(Icons.Outlined.Key, "Passkeys & drawing")
            }
        }
    }
}

@Composable
private fun Feature(icon: ImageVector, label: String) {
    Row(
        Modifier
            .background(Color.White.copy(alpha = 0.08f), CircleShape)
            .border(1.dp, Color.White.copy(alpha = 0.14f), CircleShape)
            .padding(horizontal = 10.dp, vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, contentDescription = null, tint = Mint, modifier = Modifier.size(14.dp))
        Text(label, color = Color.White, fontSize = 12.sp, modifier = Modifier.padding(start = 5.dp))
    }
}

@Composable
fun LockScreen(email: String?, busy: Boolean, onUnlock: () -> Unit, onSignOut: () -> Unit) {
    // Ask straight away when the screen opens; the button is there to retry
    LaunchedEffect(Unit) { onUnlock() }
    Column(
        Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(Modifier.size(140.dp).background(MintSoft, CircleShape), contentAlignment = Alignment.Center) {
            BrandMark(88.dp)
        }
        Text("AdaptiveAuth is locked", style = MaterialTheme.typography.headlineSmall, color = Ink, modifier = Modifier.padding(top = 8.dp))
        Text(
            "Signed in as ${email.orEmpty()}",
            color = Muted,
            fontSize = 14.sp,
            modifier = Modifier.background(Color.White, CircleShape).padding(horizontal = 14.dp, vertical = 6.dp),
        )
        Text("Use your fingerprint, face or screen lock to open the console.", color = Muted, fontSize = 14.sp)
        if (busy) CircularProgressIndicator(color = MintDark)
        PrimaryButton("Unlock", modifier = Modifier.fillMaxWidth(), enabled = !busy, onClick = onUnlock)
        TextButton(onClick = onSignOut, enabled = !busy) { Text("Use another account", color = MintDark) }
    }
}
