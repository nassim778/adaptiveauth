package com.example.fingerprintdemo.console

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Code
import androidx.compose.material.icons.outlined.Face
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.VpnKey
import androidx.compose.material.icons.outlined.Timeline
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.fingerprintdemo.console.screens.ActivityScreen
import com.example.fingerprintdemo.console.screens.IntegrateScreen
import com.example.fingerprintdemo.console.screens.KeysScreen
import com.example.fingerprintdemo.console.screens.OverviewScreen
import com.example.fingerprintdemo.console.screens.QuicklookScreen
import com.example.fingerprintdemo.ui.theme.CardBg
import com.example.fingerprintdemo.ui.theme.Ink
import com.example.fingerprintdemo.ui.theme.Mint
import com.example.fingerprintdemo.ui.theme.PageBg

private enum class Tab(val label: String, val icon: ImageVector) {
    Overview("Overview", Icons.Outlined.Home),
    Keys("Keys", Icons.Outlined.VpnKey),
    Quicklook("Quicklook", Icons.Outlined.Face),
    Integrate("Integrate", Icons.Outlined.Code),
    Activity("Activity", Icons.Outlined.Timeline),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ConsoleApp(vm: ConsoleViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    var tab by remember { mutableStateOf(Tab.Overview) }
    var showCreate by remember { mutableStateOf(false) }
    val snackbar = remember { SnackbarHostState() }

    LaunchedEffect(state.message) {
        val msg = state.message ?: return@LaunchedEffect
        snackbar.showSnackbar(msg)
        vm.consumeMessage()
    }

    Scaffold(
        containerColor = PageBg,
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            TopAppBar(
                title = { Text("AdaptiveAuth") },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = CardBg, titleContentColor = Ink),
                actions = {
                    Text(
                        state.statusLabel,
                        modifier = Modifier.padding(end = 16.dp),
                        color = if (state.online) Mint else Ink,
                    )
                },
            )
        },
        floatingActionButton = {
            if (tab == Tab.Overview || tab == Tab.Keys) {
                FloatingActionButton(onClick = { showCreate = true }, containerColor = Mint, contentColor = Ink) {
                    Text("+  App", modifier = Modifier.padding(horizontal = 8.dp))
                }
            }
        },
        bottomBar = {
            NavigationBar(containerColor = CardBg) {
                Tab.entries.forEach { item ->
                    NavigationBarItem(
                        selected = tab == item,
                        onClick = { tab = item },
                        icon = { Icon(item.icon, contentDescription = item.label) },
                        label = { Text(item.label) },
                    )
                }
            }
        },
    ) { padding ->
        Column(Modifier.padding(padding)) {
            when (tab) {
                Tab.Overview -> OverviewScreen(state, vm::selectApp, vm::setHost, vm::refresh)
                Tab.Keys -> KeysScreen(state, vm::selectApp)
                Tab.Quicklook -> QuicklookScreen()
                Tab.Integrate -> IntegrateScreen(state)
                Tab.Activity -> ActivityScreen(state, vm::loadActivity)
            }
        }
    }

    if (showCreate) {
        CreateAppDialog(
            onDismiss = { showCreate = false },
            onCreate = { name, pkg, radius ->
                showCreate = false
                vm.createApp(name, pkg, radius)
            },
        )
    }

    if (state.newSecret != null && state.newPublic != null) {
        val context = LocalContext.current
        AlertDialog(
            onDismissRequest = vm::consumeNewKeys,
            title = { Text("Save your secret key") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("This is the only time the secret is visible.")
                    Text("Public  ${state.newPublic}", fontFamily = FontFamily.Monospace)
                    Text("Secret  ${state.newSecret}", fontFamily = FontFamily.Monospace)
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    copy(context, state.newSecret.orEmpty())
                    vm.consumeNewKeys()
                }) { Text("Copy secret") }
            },
            dismissButton = {
                TextButton(onClick = vm::consumeNewKeys) { Text("Done") }
            },
        )
    }
}

@Composable
private fun CreateAppDialog(onDismiss: () -> Unit, onCreate: (String, String, Double) -> Unit) {
    var name by remember { mutableStateOf("") }
    var pkg by remember { mutableStateOf("") }
    var radius by remember { mutableStateOf("50") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("New Android app") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedTextField(name, { name = it }, label = { Text("App name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(pkg, { pkg = it }, label = { Text("applicationId") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(radius, { radius = it }, label = { Text("Location radius (km)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            TextButton(
                enabled = name.isNotBlank() && pkg.isNotBlank(),
                onClick = { onCreate(name.trim(), pkg.trim(), radius.toDoubleOrNull() ?: 50.0) },
            ) { Text("Create and show keys") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
