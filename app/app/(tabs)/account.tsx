import React, { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View, Text, TouchableOpacity, SafeAreaView, FlatList, Platform, Modal, TouchableWithoutFeedback, ScrollView, Dimensions, Switch, ActivityIndicator, KeyboardAvoidingView } from 'react-native';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useAuth } from '@/auth/AuthContext';
import Ionicons from '@expo/vector-icons/Ionicons';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { apiService } from '@/service/apiService';
import { getDeviceOS } from '@/service/deviceService';
import { rewrapWithNewPassword, regenerateRecoveryCode, getMasterKey } from '@/service/keyService';
import { getAutoReadSetting, setAutoReadSetting } from '@/service/syncEngine';
import { Device } from '@/service/models';
import Header from '@/components/Header';
import Alert from '@/components/Alert';
import Confirmation from '@/components/Confirmation';
import RecoveryCodeModal from '@/components/RecoveryCodeModal';
import DeleteAccountModal from '@/components/DeleteAccountModal';
import useDeviceDetails from '@/hooks/useDeviceDetails';
import NoItemsComponent from '@/components/NoItems';
import { ThemeTokens } from '@/constants/Colors';
import { useTheme, useThemedStyles } from '@/hooks/useTheme';
import AmbientBackdrop from '@/components/AmbientBackdrop';
import Reveal from '@/components/Reveal';
import PasswordField from '@/components/PasswordField';
import PasswordStrength from '@/components/PasswordStrength';
import { passwordAssessment } from '@/utils/passwordStrength';
import { useRouter } from 'expo-router';
import { getLocalServerConfig, setLocalServerConfig, testLocalServer } from '@/service/localSyncService';

export default function Account() {
    const router = useRouter();
    const t = useTheme();
    const styles = useThemedStyles(makeStyles);
    const [name, setName] = useState('');
    const [devices, setDevices] = useState<Device[]>([]);
    const [renameModalVisible, setRenameModalVisible] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const [formDeviceName, setFormDeviceName] = useState('');
    const [isWideScreen, setIsWideScreen] = useState(Dimensions.get('window').width >= 768);

    const { user, authReady, logout, encryptionReady } = useAuth();
    const email = user?.email || '';
    const [alertVisible, setAlertVisible] = useState(false);
    const [alertMessage, setAlertMessage] = useState('');
    const [confirmationVisible, setConfirmationVisible] = useState(false);
    const [deviceToRemove, setDeviceToRemove] = useState<Device | null>(null);
    const { deviceId } = useDeviceDetails();

    // Security section state
    const [autoRead, setAutoRead] = useState(false);
    const [passwordModalVisible, setPasswordModalVisible] = useState(false);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmNewPassword, setConfirmNewPassword] = useState('');
    const [passwordBusy, setPasswordBusy] = useState(false);
    const [passwordError, setPasswordError] = useState('');
    const [recoveryConfirmVisible, setRecoveryConfirmVisible] = useState(false);
    const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
    const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
    const [localEnabled, setLocalEnabled] = useState(false);
    const [localUrl, setLocalUrl] = useState('');
    const [localToken, setLocalToken] = useState('');
    const [localBusy, setLocalBusy] = useState(false);


    const showAlert = (message: string) => {
        setAlertVisible(true);
        setAlertMessage(message);
        setTimeout(() => setAlertVisible(false), 3000);
    };

    useEffect(() => {
        let active = true;
        setName('');
        setDevices([]);
        const subscription = Dimensions.addEventListener('change', () => {
            setIsWideScreen(Dimensions.get('window').width >= 768);
        });

        const initialize = async () => {
            try {
                if (user) {
                    const userData = await apiService.syncUser();
                    if (userData && active) setName(userData.name);
                    const fetchedDevices = await apiService.getDevices();
                    const setting = await getAutoReadSetting();
                    if (active) { setDevices(fetchedDevices); setAutoRead(setting); }
                }
            } catch {
                // Backend unreachable; screen still renders.
            }
        };
        initialize();
        void getLocalServerConfig().then(config => {
            if (!active) return;
            setLocalEnabled(config.enabled); setLocalUrl(config.url); setLocalToken(config.token);
        });

        return () => { active = false; subscription.remove(); };
    }, [user, deviceId]);

    useEffect(() => {
        if (authReady && !user) {
            router.replace({ pathname: '/', params: { login: '1' } });
        }
    }, [authReady, router, user]);

    const handleSaveName = async () => {
        if (!user) return;
        try {
            await apiService.syncUser(name);
            showAlert('Account information saved!');
        } catch {
            showAlert('Failed to save account information');
        }
    };

    const handleToggleAutoRead = async (value: boolean) => {
        try {
            await setAutoReadSetting(value);
            setAutoRead(value);
        } catch { showAlert('Could not save clipboard preference'); return; }
        if (Platform.OS === 'ios' && value) {
            showAlert('Note: iOS shows a paste banner whenever the app reads the clipboard.');
        }
    };

    const handleSaveLocalServer = async () => {
        if (!/^https?:\/\/[^\s]+$/i.test(localUrl.trim()) || !localToken.trim()) {
            showAlert('Enter the desktop server URL and pairing token.'); return;
        }
        setLocalBusy(true);
        try {
            const config = await setLocalServerConfig({ enabled: localEnabled, url: localUrl, token: localToken });
            await testLocalServer(config);
            showAlert('Connected to the desktop. Reopen CloudClip to use local sync.');
        } catch (error) { showAlert(error instanceof Error ? error.message : 'Could not reach the desktop'); }
        finally { setLocalBusy(false); }
    };

    const handleRenameDevice = async () => {
        if (formDeviceName.trim().length < 3) {
            setErrorMessage('Device name must be at least 3 characters long.');
            return;
        }
        if (deviceId && user) {
            try {
                await apiService.registerDevice(deviceId, formDeviceName.trim(), getDeviceOS());
                setRenameModalVisible(false);
                setFormDeviceName('');
                setErrorMessage('');
                setDevices(await apiService.getDevices());
                showAlert('Device name updated!');
            } catch {
                setErrorMessage('Failed to update device.');
            }
        }
    };

    const handleRemoveDevice = async () => {
        setConfirmationVisible(false);
        if (!deviceToRemove) return;
        try {
            await apiService.deleteDevice(deviceToRemove.deviceId);
            setDevices(prev => prev.filter(d => d.deviceId !== deviceToRemove.deviceId));
            showAlert('Device removed successfully.');
        } catch {
            showAlert('Failed to remove device.');
        }
    };

    const handleChangePassword = async () => {
        setPasswordError('');
        if (!currentPassword || !newPassword || !confirmNewPassword) {
            setPasswordError('Please fill in all fields.');
            return;
        }
        if (newPassword !== confirmNewPassword) {
            setPasswordError('New passwords do not match.');
            return;
        }
        if (!passwordAssessment(newPassword, [user?.email ?? '', name]).acceptable) {
            setPasswordError('Choose a unique password of at least 12 characters. Avoid common words or personal details.');
            return;
        }
        if (!user?.email) return;
        setPasswordBusy(true);
        try {
            if (!await getMasterKey(true)) throw new Error('Unlock your data before changing your password.');
            const credential = EmailAuthProvider.credential(user.email, currentPassword);
            await reauthenticateWithCredential(user, credential);
            await updatePassword(user, newPassword);
            try {
                await rewrapWithNewPassword(newPassword);
            } catch {
                // A lost response may mean the wrap DID commit. Never blindly
                // roll Firebase back, which could strand the newly wrapped key.
                throw new Error('Your sign-in password changed, but the encryption update could not be confirmed. Stay signed in and retry using your new password as the current password, or recover with your recovery code.');
            }
            setPasswordModalVisible(false);
            setCurrentPassword('');
            setNewPassword('');
            setConfirmNewPassword('');
            showAlert('Password changed successfully.');
        } catch (error: any) {
            if (error?.code === 'auth/invalid-credential' || error?.code === 'auth/wrong-password') {
                setPasswordError('Current password is incorrect.');
            } else if (error?.code === 'auth/weak-password') {
                setPasswordError('New password is too weak.');
            } else {
                setPasswordError(error instanceof Error ? error.message : 'Failed to change password. Please try again.');
            }
        } finally {
            setPasswordBusy(false);
        }
    };

    const handleRegenerateRecovery = async () => {
        setRecoveryConfirmVisible(false);
        try {
            const code = await regenerateRecoveryCode();
            setRecoveryCode(code);
        } catch (error) {
            showAlert(error instanceof Error ? error.message : 'Failed to generate recovery code.');
        }
    };

    const isCurrentDevice = (item: Device) => item.deviceId === deviceId;

    const renderItem = ({ item }: { item: Device }) => {
        return (
            <View style={[
                isCurrentDevice(item) ? styles.itemHighlighted : null,
                styles.itemContainerLight
            ]}>
                <View style={styles.textContainer}>
                    <Text style={styles.itemTitle}>
                        {item.deviceName}{isCurrentDevice(item) ? ' (this device)' : ''}
                    </Text>
                    <Text style={styles.itemSubtitle}>Type: {item.os}</Text>
                </View>
                <View style={styles.iconsContainer}>
                    {isCurrentDevice(item) && (
                        <TouchableOpacity onPress={() => { setFormDeviceName(item.deviceName); setRenameModalVisible(true); }} style={styles.iconButton}>
                            <Ionicons name="pencil-outline" size={24} color={t.icon} />
                        </TouchableOpacity>
                    )}
                    <TouchableOpacity onPress={() => { setDeviceToRemove(item); setConfirmationVisible(true); }} style={styles.iconButton}>
                        <Ionicons name="trash-outline" size={24} color={t.icon} />
                    </TouchableOpacity>
                </View>
            </View>
        );
    };

    // Authentication is still restoring, or this route is on its way back to
    // the homepage login flow. Do not render a dead-end guest account screen.
    if (!authReady || !user) return null;

    return (
        <>
            <Alert message={alertMessage} visible={alertVisible} />
            <Confirmation
                message="Remove this device?"
                visible={confirmationVisible}
                onDismiss={() => setConfirmationVisible(false)}
                buttons={[
                    { label: 'No', onPress: () => setConfirmationVisible(false) },
                    { label: 'Yes', onPress: handleRemoveDevice },
                ]}
                subtitle={''} />
            <Confirmation
                message="Generate a new recovery code?"
                subtitle="Your old recovery code will stop working."
                visible={recoveryConfirmVisible}
                onDismiss={() => setRecoveryConfirmVisible(false)}
                buttons={[
                    { label: 'Cancel', onPress: () => setRecoveryConfirmVisible(false) },
                    { label: 'Generate', onPress: handleRegenerateRecovery },
                ]}
            />
            <DeleteAccountModal
                visible={deleteConfirmVisible}
                onClose={() => setDeleteConfirmVisible(false)}
                onDeleted={() => showAlert('Your account and all data have been deleted.')}
            />
            {recoveryCode && (
                <RecoveryCodeModal visible={true} code={recoveryCode} onDone={() => setRecoveryCode(null)} />
            )}
            <ScrollView
                contentContainerStyle={{ flexGrow: 1 }}
                showsVerticalScrollIndicator={false}
                horizontal={false}
            >
                <SafeAreaView style={styles.safeArea}>
                    <AmbientBackdrop />
                    {/* Rename current device */}
                    <Modal
                        animationType="fade"
                        transparent={true}
                        visible={renameModalVisible}
                        onRequestClose={() => setRenameModalVisible(false)}
                    >
                        <TouchableWithoutFeedback onPress={() => setRenameModalVisible(false)}>
                            <View style={styles.modalContainer}>
                                <TouchableWithoutFeedback>
                                    <View style={styles.modalView}>
                                        <Text style={styles.modalText}>Device Name:</Text>
                                        <TextInput
                                            style={styles.input}
                                            value={formDeviceName}
                                            onChangeText={setFormDeviceName}
                                        />
                                        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
                                        <TouchableOpacity style={styles.buttonPrimary} onPress={handleRenameDevice}>
                                            <Text style={styles.buttonPrimaryText}>Save Device Name</Text>
                                        </TouchableOpacity>
                                    </View>
                                </TouchableWithoutFeedback>
                            </View>
                        </TouchableWithoutFeedback>
                    </Modal>

                    {/* Change password */}
                    <Modal
                        animationType="fade"
                        transparent={true}
                        visible={passwordModalVisible}
                        onRequestClose={() => setPasswordModalVisible(false)}
                    >
                        <KeyboardAvoidingView style={styles.modalContainer} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.passwordModalScroll}>
                                <TouchableWithoutFeedback onPress={() => !passwordBusy && setPasswordModalVisible(false)}>
                                  <View style={styles.passwordBackdrop}>
                                   <TouchableWithoutFeedback>
                                    <View style={styles.modalView}>
                                        <Text style={styles.modalText}>Change Password</Text>
                                        <PasswordField
                                            containerStyle={styles.passwordInput}
                                            placeholder="Current password"
                                            value={currentPassword}
                                            onChangeText={setCurrentPassword}
                                        />
                                        <PasswordField
                                            containerStyle={styles.passwordInput}
                                            placeholder="New password"
                                            autoComplete="new-password"
                                            value={newPassword}
                                            onChangeText={setNewPassword}
                                        />
                                        <PasswordStrength password={newPassword} personalWords={[user?.email ?? '', name]} />
                                        <PasswordField
                                            containerStyle={styles.passwordInput}
                                            placeholder="Confirm new password"
                                            autoComplete="new-password"
                                            value={confirmNewPassword}
                                            onChangeText={setConfirmNewPassword}
                                        />
                                        {passwordError ? <Text style={styles.errorText}>{passwordError}</Text> : null}
                                        <TouchableOpacity style={styles.buttonPrimary} onPress={handleChangePassword} disabled={passwordBusy}>
                                            {passwordBusy ? <ActivityIndicator color={t.onPrimary} /> : <Text style={styles.buttonPrimaryText}>Change Password</Text>}
                                        </TouchableOpacity>
                                    </View>
                                   </TouchableWithoutFeedback>
                                  </View>
                                </TouchableWithoutFeedback>
                            </ScrollView>
                        </KeyboardAvoidingView>
                    </Modal>

                    <Header />
                    <Reveal>
                    <ThemedView style={styles.accountShell}>
                        {user ? (
                            <View style={isWideScreen ? styles.wideContent : styles.narrowContent}>
                                <View style={styles.accountHero}>
                                    <View style={styles.avatar}><Text style={styles.avatarText}>{(name || email || 'C').slice(0, 1).toUpperCase()}</Text></View>
                                    <View style={styles.heroCopy}><Text style={styles.eyebrow}>PERSONAL SPACE</Text><ThemedText style={styles.heroTitle}>{name ? `Hello, ${name.split(' ')[0]}.` : 'Your account.'}</ThemedText><Text style={styles.heroSubtitle}>Manage the devices and security behind your private clipboard.</Text></View>
                                </View>
                                <ThemedView style={styles.containerLight}>
                                <View style={styles.sectionHeading}><View style={styles.sectionIcon}><Ionicons name="person-outline" size={19} color={t.primary} /></View><View><ThemedText style={styles.sectionTitle}>Profile</ThemedText><Text style={styles.sectionHint}>How you appear across CloudClip</Text></View></View>
                                <View style={styles.fieldContainer}>
                                    <Text style={styles.fieldLabel}>EMAIL ADDRESS</Text>
                                    <TextInput
                                        style={styles.emailInput}
                                        value={email}
                                        editable={false}
                                    />
                                </View>
                                <View style={styles.fieldContainer}>
                                    <Text style={styles.fieldLabel}>DISPLAY NAME</Text>
                                    <TextInput
                                        style={styles.inputLight}
                                        onChangeText={setName}
                                        value={name}
                                        placeholder="Enter your name"
                                        placeholderTextColor={t.placeholder}
                                    />
                                </View>
                                <TouchableOpacity style={styles.buttonPrimary} onPress={handleSaveName}>
                                    <Text style={styles.buttonPrimaryText}>Save profile</Text><Ionicons name="arrow-forward" size={17} color={t.onPrimary} />
                                </TouchableOpacity>
                                </ThemedView>
                                <ThemedView style={styles.containerLight}>
                                    <View style={styles.sectionHeading}><View style={styles.sectionIcon}><Ionicons name="hardware-chip-outline" size={19} color={t.primary} /></View><View><ThemedText style={styles.sectionTitle}>Connected devices</ThemedText><Text style={styles.sectionHint}>Every place your clips can appear</Text></View></View>
                                    {devices.length > 0 ? (
                                        <FlatList
                                            data={devices}
                                            keyExtractor={(item) => item.deviceId || ''}
                                            renderItem={renderItem}
                                            contentContainerStyle={styles.listContent}
                                        />) : (
                                        <NoItemsComponent></NoItemsComponent>
                                    )}
                                </ThemedView>
                                <ThemedView style={styles.containerLight}>
                                    <View style={styles.sectionHeading}><View style={styles.sectionIcon}><Ionicons name="shield-checkmark-outline" size={19} color={t.primary} /></View><View><ThemedText style={styles.sectionTitle}>Sync & security</ThemedText><Text style={styles.sectionHint}>Privacy controls for your encrypted data</Text></View></View>
                                    <View style={styles.localConnectCard}>
                                        <View style={styles.settingRow}><View style={styles.settingTextContainer}><Text style={styles.settingTitle}>Use desktop local server</Text><Text style={styles.settingSubtitle}>Sync directly over your Wi-Fi instead of CloudClip's cloud. The desktop server must be running.</Text></View><Switch value={localEnabled} onValueChange={setLocalEnabled} /></View>
                                        <Text style={styles.fieldLabel}>SERVER URL</Text><TextInput autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="http://192.168.1.20:8765" placeholderTextColor={t.placeholder} style={styles.inputLight} value={localUrl} onChangeText={setLocalUrl} />
                                        <Text style={[styles.fieldLabel, { marginTop: 14 }]}>PAIRING TOKEN</Text><TextInput autoCapitalize="none" autoCorrect={false} secureTextEntry placeholder="Paste the token shown on your desktop" placeholderTextColor={t.placeholder} style={styles.inputLight} value={localToken} onChangeText={setLocalToken} />
                                        <TouchableOpacity disabled={localBusy} style={styles.buttonPrimary} onPress={handleSaveLocalServer}>{localBusy ? <ActivityIndicator color={t.onPrimary} /> : <Text style={styles.buttonPrimaryText}>Save & test connection</Text>}</TouchableOpacity>
                                    </View>
                                    <View style={styles.settingRow}>
                                        <View style={styles.settingTextContainer}>
                                            <Text style={styles.settingTitle}>Read clipboard on open</Text>
                                            <Text style={styles.settingSubtitle}>
                                                When enabled, CloudClip reads your clipboard while open, encrypts its text and uploads it to your account for your other devices. It can also replace your clipboard with your latest synced text.
                                                {Platform.OS === 'ios' ? ' iOS shows a paste banner on every read.' : ''}
                                            </Text>
                                        </View>
                                        <Switch value={autoRead} onValueChange={handleToggleAutoRead} />
                                    </View>
                                    <TouchableOpacity style={styles.settingButton} onPress={() => setPasswordModalVisible(true)}>
                                        <Ionicons name="key-outline" size={20} color={t.icon} />
                                        <Text style={styles.settingButtonText}>Change password</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.settingButton}
                                        onPress={() => encryptionReady ? setRecoveryConfirmVisible(true) : showAlert('Unlock your data first')}
                                    >
                                        <Ionicons name="shield-checkmark-outline" size={20} color={t.icon} />
                                        <Text style={styles.settingButtonText}>Generate new recovery code</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.settingButton} onPress={() => setDeleteConfirmVisible(true)}>
                                        <Ionicons name="trash-outline" size={20} color={t.danger} />
                                        <Text style={[styles.settingButtonText, styles.dangerText]}>
                                            Delete account & all data
                                        </Text>
                                    </TouchableOpacity>
                                </ThemedView>

                                <TouchableOpacity style={styles.logoutButton} onPress={logout}>
                                    <Text style={styles.logoutButtonText}>Sign out</Text>
                                </TouchableOpacity>
                            </View>
                        ) : null}
                    </ThemedView >
                    </Reveal>
                </SafeAreaView >
            </ScrollView>
        </>
    );
}

const makeStyles = (t: ThemeTokens) => StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: t.background,
        paddingTop: Platform.OS === 'web' ? 0 : 30,
        position: 'relative',
    },
    iconsContainer: {
        flexDirection: 'row',
    },
    iconButton: {
        marginLeft: 8,
        width: 38,
        height: 38,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 12,
        backgroundColor: t.surface,
        borderWidth: 1,
        borderColor: t.borderSubtle,
    },
    text: {
        fontSize: 16,
        color: t.text,
    },
    textContainer: {
        flex: 1,
    },
    accountShell: { width: '100%', maxWidth: 920, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 48, paddingBottom: 100, backgroundColor: 'transparent' },
    accountHero: { flexDirection: 'row', alignItems: 'center', gap: 18, marginBottom: 28, paddingHorizontal: 4 },
    avatar: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: t.primaryStrong, shadowColor: t.primaryStrong, shadowOpacity: 0.3, shadowRadius: 22, shadowOffset: { width: 0, height: 10 } },
    avatarText: { color: t.onPrimary, fontSize: 28, fontWeight: '800' },
    heroCopy: { flex: 1 }, eyebrow: { color: t.primary, fontSize: 9, fontWeight: '800', letterSpacing: 1.8, marginBottom: 4 },
    heroTitle: { color: t.text, fontSize: 36, lineHeight: 42, fontWeight: '800', letterSpacing: -1.4 },
    heroSubtitle: { color: t.textMuted, fontSize: 13, lineHeight: 20, marginTop: 3 },
    containerLight: {
        backgroundColor: t.glass,
        paddingVertical: 26,
        marginBottom: 18,
        borderRadius: 24,
        paddingHorizontal: 24,
        borderWidth: 1,
        borderColor: t.borderSubtle,
        shadowColor: t.shadow,
        shadowOpacity: 0.06,
        shadowRadius: 28,
        shadowOffset: { width: 0, height: 12 },
    },
    sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24 },
    sectionIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: t.primarySoft },
    sectionTitle: { color: t.text, fontSize: 19, lineHeight: 24, fontWeight: '700', letterSpacing: -0.5 },
    sectionHint: { color: t.textMuted, fontSize: 11, marginTop: 2 },
    fieldLabel: { color: t.textMuted, fontSize: 9, fontWeight: '800', letterSpacing: 1.4, marginBottom: 8 },
    fieldContainer: {
        marginBottom: 16,
    },
    inputLight: {
        height: 52,
        borderColor: t.border,
        borderWidth: 1,
        marginTop: 2,
        paddingHorizontal: 14,
        backgroundColor: t.surfaceAlt,
        color: t.text,
        borderRadius: 14,
    },
    buttonPrimary: {
        marginTop: 12,
        minHeight: 48,
        paddingVertical: 12,
        paddingHorizontal: 18,
        borderRadius: 14,
        backgroundColor: t.primaryStrong,
        alignItems: 'center',
        justifyContent: 'center',
        alignSelf: 'flex-start',
        flexDirection: 'row',
        gap: 10,
        minWidth: 140,
        shadowColor: t.primaryStrong,
        shadowOpacity: 0.24,
        shadowRadius: 14,
    },
    buttonPrimaryText: {
        color: t.onPrimary,
        fontSize: 16,
    },
    listContent: {
        paddingTop: 15,
        paddingBottom: 16,
    },
    itemContainerLight: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        marginBottom: 16,
        borderRadius: 16,
        backgroundColor: t.surfaceAlt,
        shadowColor: t.shadow,
        shadowOpacity: 0.04,
        shadowOffset: { width: 0, height: 2 },
        shadowRadius: 14,
        elevation: 2,
    },
    itemTitle: {
        fontSize: 18,
        color: t.text,
    },
    itemSubtitle: {
        fontSize: 14,
        color: t.textMuted,
    },
    containerCenter: {
        padding: 40, marginTop: 32, borderRadius: 24, borderWidth: 1, borderColor: t.borderSubtle,
        flex: 1,
        backgroundColor: t.background,
        justifyContent: 'center',
        alignItems: 'center',
    },
    wideContent: {
        flex: 1,
        alignSelf: Platform.OS === 'web' ? 'center' : 'stretch',
        width: '100%', maxWidth: 800
    },
    narrowContent: {
        flex: 1,
        alignSelf: Platform.OS === 'web' ? 'center' : 'stretch',
        width: '100%'
    },
    logoutButton: {
        marginTop: 24,
        marginBottom: 24,
        paddingVertical: 12,
        borderRadius: 14,
        backgroundColor: 'transparent',
        alignItems: 'center'
    },
    logoutButtonText: {
        fontWeight: 'bold',
        textDecorationLine: 'underline',
        color: t.text,
    },
    itemHighlighted: {
        borderWidth: 2,
        borderColor: t.accent,
    },
    settingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 16,
        paddingHorizontal: 2,
    },
    localConnectCard: { paddingBottom: 18, marginBottom: 6, borderBottomWidth: 1, borderBottomColor: t.borderSubtle },
    settingTextContainer: {
        flex: 1,
        marginRight: 12,
    },
    settingTitle: {
        fontSize: 16,
        color: t.text,
    },
    settingSubtitle: {
        fontSize: 13,
        color: t.textMuted,
    },
    settingButton: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 54,
        paddingVertical: 14,
        borderTopWidth: 1,
        borderTopColor: t.borderSubtle,
    },
    settingButtonText: {
        fontSize: 16,
        color: t.text,
        marginLeft: 10,
    },
    dangerText: {
        color: t.danger,
    },
    modalContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: t.overlay,
    },
    modalView: {
        width: '100%',
        maxWidth: 420,
        backgroundColor: t.surface,
        borderRadius: 22,
        padding: 20,
        shadowColor: t.shadow,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.10,
        shadowRadius: 4,
        elevation: 5,
    },
    passwordModalScroll: { flexGrow: 1 },
    passwordBackdrop: { flexGrow: 1, minHeight: '100%', width: '100%', justifyContent: 'center', alignItems: 'center', padding: 16 },
    passwordInput: { marginBottom: 12 },
    modalText: {
        fontSize: 18,
        marginBottom: 15,
        color: t.text,
    },
    input: {
        height: 48,
        width: '100%',
        borderColor: t.border,
        borderWidth: 1,
        marginBottom: 12,
        paddingHorizontal: 10,
        color: t.text,
        backgroundColor: t.surface,
    },
    errorText: {
        color: t.danger,
        marginBottom: 10,
    },
    emailInput: {
        height: 52,
        borderColor: t.border,
        borderWidth: 1,
        marginTop: 2,
        paddingHorizontal: 14,
        color: t.textDisabled,
        backgroundColor: t.surfaceAlt,
        borderRadius: 14,
    }
});
