package com.example.fingerprintdemo.console

import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.ui.text.font.FontWeight
import com.example.fingerprintdemo.ui.theme.MintDark
import com.example.fingerprintdemo.ui.theme.MintSoft
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.outlined.Code
import androidx.compose.material.icons.outlined.Face
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Timeline
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.fingerprintdemo.console.screens.ActivityScreen
import com.example.fingerprintdemo.console.screens.IntegrateScreen
import com.example.fingerprintdemo.console.screens.LockScreen
import com.example.fingerprintdemo.console.screens.OverviewScreen
import com.example.fingerprintdemo.console.screens.QuicklookScreen
import com.example.fingerprintdemo.console.screens.SettingsScreen
import com.example.fingerprintdemo.console.screens.SignInScreen
import com.example.fingerprintdemo.ui.theme.CardBg
import com.example.fingerprintdemo.ui.theme.Ink
import com.example.fingerprintdemo.ui.theme.Muted
import com.example.fingerprintdemo.ui.theme.PageBg
import com.example.fingerprintdemo.ui.theme.Warn

private enum class Tab(val label: String, val icon: ImageVector) {
    Overview("Apps", Icons.Outlined.Home),
    Settings("Settings", Icons.Outlined.Settings),
    Quicklook("Quicklook", Icons.Outlined.Face),
    Integrate("Integrate", Icons.Outlined.Code),
    Activity("Activity", Icons.Outlined.Timeline),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ConsoleApp(vm: ConsoleViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    val activity = LocalContext.current as FragmentActivity

    LaunchedEffect(state.message) {
        val msg = state.message ?: return@LaunchedEffect
        vm.consumeMessage()
        snackbar.showSnackbar(msg)
    }

    Scaffold(
        containerColor = PageBg,
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            TopAppBar(
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        BrandMark(34.dp)
                        Column(Modifier.padding(start = 12.dp)) {
                            Text("AdaptiveAuth", style = MaterialTheme.typography.titleMedium, color = Ink)
                            Text("Developer console", style = MaterialTheme.typography.bodySmall, color = Muted)
                        }
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = CardBg, titleContentColor = Ink),
                actions = { if (state.auth == AuthStage.SignedIn) AccountMenu(state.email, vm::signOut) },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            when (state.auth) {
                AuthStage.Starting -> CircularProgressIndicator(Modifier.align(Alignment.Center))
                AuthStage.SignedOut -> SignInScreen(state.busy, vm::signIn, vm::signUp, vm::sendPasswordReset)
                AuthStage.Locked -> LockScreen(
                    email = state.email,
                    busy = state.busy,
                    onUnlock = {
                        promptUnlock(activity, ConsoleViewModel.UNLOCK_AUTHENTICATORS, onSuccess = vm::unlock,
                            onError = { /* shown by the system prompt; the Unlock button retries */ })
                    },
                    onSignOut = vm::signOut,
                )
                AuthStage.SignedIn -> SignedInConsole(state, vm)
            }
        }
    }

    state.reveal?.let { SecretDialog(it, vm::consumeReveal) }
}

@Composable
private fun SignedInConsole(state: ConsoleUiState, vm: ConsoleViewModel) {
    var tab by rememberSaveable { mutableStateOf(Tab.Overview) }
    var showCreate by remember { mutableStateOf(false) }

    Scaffold(
        containerColor = PageBg,
        bottomBar = {
            NavigationBar(containerColor = CardBg, tonalElevation = 0.dp) {
                Tab.entries.forEach { item ->
                    NavigationBarItem(
                        selected = tab == item,
                        onClick = {
                            tab = item
                            if (item == Tab.Activity) vm.loadActivity()
                        },
                        icon = { Icon(item.icon, contentDescription = item.label) },
                        label = { Text(item.label, fontSize = 11.sp, fontWeight = if (tab == item) FontWeight.Bold else FontWeight.Medium) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = MintDark,
                            selectedTextColor = MintDark,
                            indicatorColor = MintSoft,
                            unselectedIconColor = Muted,
                            unselectedTextColor = Muted,
                        ),
                    )
                }
            }
        },
    ) { inner ->
        Column(Modifier.padding(inner)) {
            when (tab) {
                Tab.Overview -> OverviewScreen(state, vm::selectApp, onCreate = { showCreate = true }, onRefresh = vm::refresh)
                Tab.Settings -> SettingsScreen(
                    state,
                    onSave = vm::saveSettings,
                    onAddSignature = vm::addAndroidSignature,
                    onRemoveOrigin = vm::removeOrigin,
                    onRotate = vm::rotateSecret,
                    onDelete = vm::deleteApp,
                )
                Tab.Quicklook -> QuicklookScreen()
                Tab.Integrate -> IntegrateScreen(state)
                Tab.Activity -> ActivityScreen(state, vm::loadActivity)
            }
        }
    }

    if (showCreate) {
        CreateAppDialog(
            onDismiss = { showCreate = false },
            onCreate = { name, origins, radius ->
                showCreate = false
                vm.createApp(name, origins, radius)
            },
        )
    }
}

@Composable
private fun AccountMenu(email: String?, onSignOut: () -> Unit) {
    var open by remember { mutableStateOf(false) }
    IconButton(onClick = { open = true }) { Icon(Icons.AutoMirrored.Outlined.Logout, contentDescription = "Account") }
    DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
        DropdownMenuItem(text = { Text(email.orEmpty(), color = Muted, fontSize = 13.sp) }, onClick = {}, enabled = false)
        DropdownMenuItem(text = { Text("Sign out") }, onClick = { open = false; onSignOut() })
    }
}

@Composable
private fun SecretDialog(reveal: SecretReveal, onDone: () -> Unit) {
    val context = LocalContext.current
    var copied by remember { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = {}, // must be closed deliberately: the secret is never shown again
        title = { Text(reveal.title) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("This is the only time the secret key is shown. Store it on your server as ADAPTIVE_AUTH_SECRET_KEY.", color = Warn)
                reveal.publicKey?.let { Text("Public  $it", fontFamily = FontFamily.Monospace, fontSize = 12.sp) }
                Text("Secret  ${reveal.secretKey}", fontFamily = FontFamily.Monospace, fontSize = 12.sp)
            }
        },
        confirmButton = {
            TextButton(onClick = { copy(context, reveal.secretKey); copied = true }) { Text(if (copied) "Copied" else "Copy secret") }
        },
        dismissButton = { TextButton(onClick = onDone) { Text("I've saved it") } },
    )
}

@Composable
private fun CreateAppDialog(onDismiss: () -> Unit, onCreate: (String, List<String>, Double) -> Unit) {
    var name by remember { mutableStateOf("") }
    var website by remember { mutableStateOf("") }
    var radius by remember { mutableStateOf("50") }
    val radiusValue = radius.toDoubleOrNull()
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("New app") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedTextField(name, { name = it }, label = { Text("App name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(
                    website, { website = it.trim() },
                    label = { Text("Website origin (optional)") },
                    placeholder = { Text("https://app.example.com") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    radius, { radius = it },
                    label = { Text("Step-up radius (km)") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    isError = radiusValue == null || radiusValue !in 1.0..20000.0,
                    modifier = Modifier.fillMaxWidth(),
                )
                Text("Android passkey signatures can be added in Settings afterwards.", color = Muted, fontSize = 12.sp)
            }
        },
        confirmButton = {
            TextButton(
                enabled = name.isNotBlank() && radiusValue != null && radiusValue in 1.0..20000.0,
                onClick = { onCreate(name.trim(), listOfNotNull(website.trimEnd('/').ifBlank { null }), radiusValue!!) },
            ) { Text("Create") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
