package tn.isg.portal.ui

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.Icon
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import tn.isg.portal.LOGIN_PLACES
import tn.isg.portal.UiState
import tn.isg.portal.currentDeviceLocation
import tn.isg.portal.net.GeoPoint

@Composable
fun LoginScreen(state: UiState, onLogin: (String, String, GeoPoint?, String) -> Unit, onCreateAccount: () -> Unit) {
    var studentId by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var placeIndex by rememberSaveable { mutableIntStateOf(0) }
    var locating by rememberSaveable { mutableStateOf(false) }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    fun submitWithGps() {
        locating = true
        scope.launch {
            val point = currentDeviceLocation(context) // null -> AdaptiveAuth asks for the drawing
            locating = false
            onLogin(studentId, password, point, if (point != null) "This phone's location" else "Location unavailable")
        }
    }

    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { submitWithGps() }

    fun submit() {
        val place = LOGIN_PLACES[placeIndex]
        if (place.usesGps) permission.launch(Manifest.permission.ACCESS_COARSE_LOCATION)
        else onLogin(studentId, password, place.point, place.label)
    }

    val busy = state.busy || locating
    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .imePadding(),
    ) {
        BrandHeader("Welcome back", "Sign in with your student ID and password.")

        Column(Modifier.padding(horizontal = 20.dp, vertical = 20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            state.error?.let { Banner(it, error = true) }

            SoftCard(padding = 18) {
                Text("Your account", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = studentId,
                    onValueChange = { studentId = it.filter(Char::isDigit).take(12) },
                    label = { Text("Student ID") },
                    leadingIcon = { Icon(Icons.Filled.Person, contentDescription = null) },
                    singleLine = true,
                    shape = MaterialTheme.shapes.medium,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Next),
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text("Password") },
                    leadingIcon = { Icon(Icons.Filled.Lock, contentDescription = null) },
                    singleLine = true,
                    shape = MaterialTheme.shapes.medium,
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            SoftCard(padding = 18) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.LocationOn, contentDescription = null, tint = IsgNavy, modifier = Modifier.size(20.dp))
                    Text("Signing in from", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(start = 8.dp).weight(1f))
                    Text(
                        "DEMO",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color(0xFF4A3800),
                        modifier = Modifier.background(IsgGoldSoft, CircleShape).padding(horizontal = 10.dp, vertical = 4.dp),
                    )
                }
                Spacer(Modifier.height(12.dp))
                Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    LOGIN_PLACES.forEachIndexed { i, place ->
                        val selected = i == placeIndex
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .clip(MaterialTheme.shapes.medium)
                                .background(if (selected) MaterialTheme.colorScheme.primaryContainer else PageBg)
                                .border(
                                    if (selected) 2.dp else 1.dp,
                                    if (selected) IsgNavy else Hairline,
                                    MaterialTheme.shapes.medium,
                                )
                                .selectable(selected = selected, onClick = { placeIndex = i }, role = Role.RadioButton)
                                .padding(horizontal = 14.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(place.label, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium, color = Ink)
                                Text(place.detail, style = MaterialTheme.typography.bodySmall, color = InkSoft)
                            }
                            RadioButton(selected = selected, onClick = null)
                        }
                    }
                }
            }

            MainButton("Sign in", busy = busy, enabled = studentId.isNotBlank() && password.isNotEmpty(), onClick = ::submit)
            OutlinedButton(
                onClick = onCreateAccount,
                enabled = !busy,
                shape = MaterialTheme.shapes.medium,
                modifier = Modifier.fillMaxWidth().height(54.dp),
            ) { Text("Create an account", style = MaterialTheme.typography.labelLarge) }

            Row(
                Modifier.fillMaxWidth().background(Color.White, MaterialTheme.shapes.medium).border(1.dp, Hairline, MaterialTheme.shapes.medium)
                    .padding(14.dp),
                verticalAlignment = Alignment.Top,
            ) {
                Icon(Icons.Filled.Info, contentDescription = null, tint = InkSoft, modifier = Modifier.size(18.dp))
                Column(Modifier.padding(start = 10.dp)) {
                    Text("Demo accounts: 20240101 · 20240102 · 20240103", style = MaterialTheme.typography.bodySmall, color = Ink,
                        fontWeight = FontWeight.Medium)
                    Text("Password isg2026. Signing in from an unusual place asks for your second factor.",
                        style = MaterialTheme.typography.bodySmall, color = InkSoft)
                }
            }
            Spacer(Modifier.height(8.dp))
        }
    }
}
