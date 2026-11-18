package tn.isg.portal

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.ui.Alignment
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import tn.isg.portal.ui.ChooseFactorScreen
import tn.isg.portal.ui.LoginScreen
import tn.isg.portal.ui.PasskeyScreen
import tn.isg.portal.ui.PortalScreen
import tn.isg.portal.ui.PortalTheme
import tn.isg.portal.ui.SecondFactorScreen
import tn.isg.portal.ui.SignupScreen

class MainActivity : ComponentActivity() {
    private val vm: PortalViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val activity = this
        setContent {
            PortalTheme {
                val state by vm.state.collectAsStateWithLifecycle()

                // Run fingerprint / face (passkey) requests with Android's Credential Manager
                LaunchedEffect(state.passkeyRequest) {
                    val request = state.passkeyRequest ?: return@LaunchedEffect
                    try {
                        vm.onPasskeyResult(Passkeys.run(activity, request))
                    } catch (e: Exception) {
                        vm.onPasskeyError(e.message ?: "Fingerprint / face failed.")
                    }
                }

                Surface(Modifier.fillMaxSize().systemBarsPadding(), color = MaterialTheme.colorScheme.background) {
                    when (state.stage) {
                        Stage.Restoring -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator()
                        }
                        Stage.Login -> LoginScreen(state, onLogin = vm::login, onCreateAccount = vm::showSignup)
                        Stage.Signup -> {
                            BackHandler(enabled = !state.busy) { vm.showLogin() }
                            SignupScreen(state, onSignup = vm::signup, onBackToLogin = vm::showLogin)
                        }
                        Stage.ChooseFactor -> {
                            BackHandler(enabled = !state.busy) { vm.cancel() }
                            ChooseFactorScreen(
                                state,
                                onFingerprintOrFace = vm::choosePasskey,
                                onDrawing = vm::chooseDrawing,
                                onCancel = vm::cancel,
                            )
                        }
                        Stage.Passkey -> {
                            BackHandler(enabled = !state.busy) { vm.cancel() }
                            PasskeyScreen(
                                state,
                                onRetry = vm::retryPasskey,
                                // While setting up, the student can switch to the drawing instead
                                onUseOther = if (state.passkeyEnrolling) vm::backToChoice else null,
                                onCancel = vm::cancel,
                            )
                        }
                        Stage.Enroll, Stage.Verify -> {
                            BackHandler(enabled = !state.busy) {
                                if (state.stage == Stage.Enroll) vm.backToChoice() else vm.cancel()
                            }
                            SecondFactorScreen(state, onSubmit = vm::submitDrawing, onClear = vm::clearPad, onCancel = vm::cancel)
                        }
                        Stage.Portal -> PortalScreen(state, onRefresh = vm::refreshPortal, onLogout = vm::logout, onDismissCheck = vm::dismissCheck)
                    }
                }
            }
        }
    }
}
