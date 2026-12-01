import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { ApiError, login } from '@/services/api';

interface PasswordModalProps {
  visible: boolean;
  onCancel: () => void;
  onSuccess: () => void;
  title?: string;
}

export default function PasswordModal({
  visible,
  onCancel,
  onSuccess,
  title = '🔐 SEGURIDAD',
}: PasswordModalProps) {
  const [password, setPassword] = useState('');
  const [verificando, setVerificando] = useState(false);

  const handleConfirm = async () => {
    if (!password.trim() || verificando) return;

    setVerificando(true);
    try {
      // La contraseña se valida en el servidor; el cliente solo guarda el token
      await login(password);
      setPassword('');
      onSuccess();
    } catch (error) {
      setPassword('');

      if (error instanceof ApiError && error.status === 401) {
        Alert.alert('❌ ERROR', 'Contraseña incorrecta');
      } else if (error instanceof ApiError && error.status === 429) {
        Alert.alert('⏳ ESPERA', error.message);
      } else if (error instanceof ApiError && error.status === 503) {
        Alert.alert(
          '⚙️ CONFIGURACIÓN',
          'El servidor no tiene la autenticación configurada (APP_PASSWORD y AUTH_SECRET).'
        );
      } else {
        Alert.alert(
          '❌ ERROR',
          error instanceof Error ? error.message : 'No se pudo verificar la contraseña'
        );
      }
    } finally {
      setVerificando(false);
    }
  };

  const handleCancel = () => {
    if (verificando) return;
    setPassword('');
    onCancel();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleCancel}
    >
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
          </View>

          <View style={styles.body}>
            <Text style={styles.label}>Ingresa la contraseña:</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              editable={!verificando}
              placeholder="••••••••"
              placeholderTextColor="#666"
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={handleConfirm}
              returnKeyType="go"
            />
          </View>

          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.button, styles.cancelButton, verificando && styles.buttonDisabled]}
              onPress={handleCancel}
              disabled={verificando}
            >
              <Text style={styles.cancelButtonText}>CANCELAR</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, styles.confirmButton, verificando && styles.buttonDisabled]}
              onPress={handleConfirm}
              disabled={verificando}
            >
              {verificando ? (
                <ActivityIndicator color="#000" />
              ) : (
                <Text style={styles.confirmButtonText}>CONFIRMAR</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modal: {
    backgroundColor: '#1a1a2e',
    borderWidth: 4,
    borderColor: '#ffd700',
    width: '100%',
    maxWidth: 400,
  },
  header: {
    backgroundColor: '#e94560',
    padding: 16,
    borderBottomWidth: 3,
    borderBottomColor: '#000',
  },
  title: {
    color: '#ffd700',
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
    letterSpacing: 2,
  },
  body: {
    padding: 20,
  },
  label: {
    color: '#eeeeee',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  input: {
    backgroundColor: '#0f3460',
    borderWidth: 3,
    borderColor: '#e94560',
    color: '#eeeeee',
    fontSize: 16,
    fontWeight: 'bold',
    padding: 12,
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
  },
  button: {
    flex: 1,
    padding: 14,
    alignItems: 'center',
    borderWidth: 3,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  cancelButton: {
    backgroundColor: '#16213e',
    borderColor: '#888',
  },
  cancelButtonText: {
    color: '#888',
    fontSize: 14,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  confirmButton: {
    backgroundColor: '#00ff00',
    borderColor: '#00aa00',
  },
  confirmButtonText: {
    color: '#000',
    fontSize: 14,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
});
