import React from 'react';
import { StyleSheet, View } from 'react-native';

interface IconProps {
  color?: string;
  size?: number;
}

export const BookOpenIcon: React.FC<IconProps> = ({ color = '#059669', size = 20 }) => {
  const scale = size / 24;
  return (
    <View style={[styles.center, { width: size, height: size }]} accessible={false}>
      <View
        style={{
          position: 'absolute',
          left: 2 * scale,
          top: 4 * scale,
          width: 9.5 * scale,
          height: 15 * scale,
          borderWidth: 1.8 * scale,
          borderColor: color,
          borderTopLeftRadius: 2 * scale,
          borderBottomLeftRadius: 2 * scale,
          borderRightWidth: 1 * scale,
        }}
      />
      <View
        style={{
          position: 'absolute',
          right: 2 * scale,
          top: 4 * scale,
          width: 9.5 * scale,
          height: 15 * scale,
          borderWidth: 1.8 * scale,
          borderColor: color,
          borderTopRightRadius: 2 * scale,
          borderBottomRightRadius: 2 * scale,
          borderLeftWidth: 1 * scale,
        }}
      />
    </View>
  );
};

export const CheckCircleIcon: React.FC<IconProps> = ({ color = '#059669', size = 20 }) => {
  const s = size;
  return (
    <View
      style={[
        styles.center,
        {
          width: s,
          height: s,
          borderRadius: s / 2,
          borderWidth: 1.8,
          borderColor: color,
        },
      ]}
      accessible={false}
    >
      <View
        style={{
          width: s * 0.42,
          height: s * 0.24,
          borderLeftWidth: 1.8,
          borderBottomWidth: 1.8,
          borderColor: color,
          transform: [{ rotate: '-45deg' }, { translateY: -s * 0.04 }],
        }}
      />
    </View>
  );
};

export const ClipboardIcon: React.FC<IconProps> = ({ color = '#475569', size = 20 }) => {
  const scale = size / 24;
  return (
    <View style={[styles.center, { width: size, height: size }]} accessible={false}>
      <View
        style={{
          width: 8 * scale,
          height: 4 * scale,
          borderWidth: 1.6 * scale,
          borderColor: color,
          borderRadius: 1.5 * scale,
          backgroundColor: '#FFFFFF',
          marginBottom: -2 * scale,
          zIndex: 1,
        }}
      />
      <View
        style={{
          width: 14 * scale,
          height: 16 * scale,
          borderWidth: 1.8 * scale,
          borderColor: color,
          borderRadius: 3 * scale,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2.5 * scale,
          paddingTop: 2 * scale,
        }}
      >
        <View style={{ width: 7 * scale, height: 1.5 * scale, backgroundColor: color, borderRadius: 1 }} />
        <View style={{ width: 7 * scale, height: 1.5 * scale, backgroundColor: color, borderRadius: 1 }} />
      </View>
    </View>
  );
};

export const AlertTriangleIcon: React.FC<IconProps> = ({ color = '#D97706', size = 20 }) => {
  const scale = size / 24;
  return (
    <View style={[styles.center, { width: size, height: size }]} accessible={false}>
      <View
        style={{
          width: 16 * scale,
          height: 16 * scale,
          borderRadius: 4 * scale,
          borderWidth: 1.8 * scale,
          borderColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: 1.8 * scale,
            height: 5.5 * scale,
            backgroundColor: color,
            borderRadius: 1,
            marginBottom: 1.5 * scale,
          }}
        />
        <View
          style={{
            width: 2 * scale,
            height: 2 * scale,
            borderRadius: 1 * scale,
            backgroundColor: color,
          }}
        />
      </View>
    </View>
  );
};

export const ChevronRightIcon: React.FC<{ color?: string; size?: number; rotated?: boolean }> = ({
  color = '#94A3B8',
  size = 14,
  rotated = false,
}) => (
  <View
    style={[
      styles.center,
      { width: size, height: size, transform: [{ rotate: rotated ? '90deg' : '0deg' }] },
    ]}
    accessible={false}
  >
    <View
      style={{
        width: size * 0.42,
        height: size * 0.42,
        borderTopWidth: 1.8,
        borderRightWidth: 1.8,
        borderColor: color,
        transform: [{ rotate: '45deg' }, { translateX: -size * 0.08 }],
      }}
    />
  </View>
);

export const CheckMarkIcon: React.FC<IconProps> = ({ color = '#059669', size = 14 }) => (
  <View style={[styles.center, { width: size, height: size }]} accessible={false}>
    <View
      style={{
        width: size * 0.62,
        height: size * 0.34,
        borderLeftWidth: 2,
        borderBottomWidth: 2,
        borderColor: color,
        transform: [{ rotate: '-45deg' }, { translateY: -size * 0.06 }],
      }}
    />
  </View>
);

export const MenuIcon: React.FC<IconProps> = ({ color = '#334155', size = 16 }) => (
  <View style={[styles.center, { width: size, height: size, gap: 3 }]} accessible={false}>
    <View style={{ width: size * 0.8, height: 1.8, backgroundColor: color, borderRadius: 1 }} />
    <View style={{ width: size * 0.8, height: 1.8, backgroundColor: color, borderRadius: 1 }} />
    <View style={{ width: size * 0.8, height: 1.8, backgroundColor: color, borderRadius: 1 }} />
  </View>
);

export const CloseIcon: React.FC<IconProps> = ({ color = '#64748B', size = 16 }) => (
  <View style={[styles.center, { width: size, height: size }]} accessible={false}>
    <View
      style={{
        position: 'absolute',
        width: size * 0.78,
        height: 1.8,
        backgroundColor: color,
        borderRadius: 1,
        transform: [{ rotate: '45deg' }],
      }}
    />
    <View
      style={{
        position: 'absolute',
        width: size * 0.78,
        height: 1.8,
        backgroundColor: color,
        borderRadius: 1,
        transform: [{ rotate: '-45deg' }],
      }}
    />
  </View>
);

export const SearchIcon: React.FC<IconProps> = ({ color = '#94A3B8', size = 16 }) => (
  <View style={[styles.center, { width: size, height: size }]} accessible={false}>
    <View
      style={{
        position: 'absolute',
        top: 1.5,
        left: 1.5,
        width: size * 0.62,
        height: size * 0.62,
        borderRadius: size * 0.31,
        borderWidth: 1.7,
        borderColor: color,
      }}
    />
    <View
      style={{
        position: 'absolute',
        bottom: 2,
        right: 1.5,
        width: size * 0.32,
        height: 1.8,
        backgroundColor: color,
        borderRadius: 1,
        transform: [{ rotate: '45deg' }],
      }}
    />
  </View>
);

export const LogOutIcon: React.FC<IconProps> = ({ color = '#DC2626', size = 15 }) => (
  <View style={[styles.center, { width: size, height: size }]} accessible={false}>
    <View
      style={{
        position: 'absolute',
        left: 1.5,
        width: size * 0.45,
        height: size * 0.78,
        borderLeftWidth: 1.6,
        borderTopWidth: 1.6,
        borderBottomWidth: 1.6,
        borderColor: color,
        borderTopLeftRadius: 2,
        borderBottomLeftRadius: 2,
      }}
    />
    <View
      style={{
        position: 'absolute',
        right: 1.5,
        width: size * 0.5,
        height: 1.6,
        backgroundColor: color,
        borderRadius: 1,
      }}
    />
    <View
      style={{
        position: 'absolute',
        right: 1.5,
        width: size * 0.28,
        height: size * 0.28,
        borderTopWidth: 1.6,
        borderRightWidth: 1.6,
        borderColor: color,
        transform: [{ rotate: '45deg' }],
      }}
    />
  </View>
);

export const RefreshIcon: React.FC<IconProps> = ({ color = '#64748B', size = 15 }) => (
  <View style={[styles.center, { width: size, height: size }]} accessible={false}>
    <View
      style={{
        width: size * 0.76,
        height: size * 0.76,
        borderRadius: size * 0.38,
        borderWidth: 1.7,
        borderColor: color,
        borderTopColor: 'transparent',
      }}
    />
    <View
      style={{
        position: 'absolute',
        top: 1.5,
        right: 2,
        width: 4,
        height: 4,
        borderTopWidth: 1.7,
        borderRightWidth: 1.7,
        borderColor: color,
      }}
    />
  </View>
);

export const FolderKanbanIcon: React.FC<IconProps> = ({ color = '#4F46E5', size = 18 }) => (
  <View style={[styles.center, { width: size, height: size }]} accessible={false}>
    <View
      style={{
        width: size * 0.82,
        height: size * 0.68,
        borderWidth: 1.7,
        borderColor: color,
        borderRadius: 3,
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-evenly',
        paddingTop: 3,
      }}
    >
      <View style={{ width: 2, height: size * 0.32, backgroundColor: color, borderRadius: 1 }} />
      <View style={{ width: 2, height: size * 0.2, backgroundColor: color, borderRadius: 1 }} />
      <View style={{ width: 2, height: size * 0.28, backgroundColor: color, borderRadius: 1 }} />
    </View>
  </View>
);

export const CalendarIcon: React.FC<IconProps> = ({ color = '#64748B', size = 14 }) => (
  <View style={[styles.center, { width: size, height: size }]} accessible={false}>
    <View
      style={{
        width: size * 0.82,
        height: size * 0.78,
        borderWidth: 1.5,
        borderColor: color,
        borderRadius: 2.5,
        marginTop: 1.5,
      }}
    >
      <View style={{ height: 3, borderBottomWidth: 1.2, borderBottomColor: color }} />
    </View>
  </View>
);

export const ClockIcon: React.FC<IconProps> = ({ color = '#475569', size = 18 }) => (
  <View
    style={[
      styles.center,
      {
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1.7,
        borderColor: color,
      },
    ]}
    accessible={false}
  >
    <View
      style={{
        position: 'absolute',
        top: size * 0.24,
        width: 1.6,
        height: size * 0.28,
        backgroundColor: color,
        borderRadius: 1,
      }}
    />
    <View
      style={{
        position: 'absolute',
        right: size * 0.24,
        width: size * 0.22,
        height: 1.6,
        backgroundColor: color,
        borderRadius: 1,
      }}
    />
  </View>
);

export const InfoIcon: React.FC<IconProps> = ({ color = '#059669', size = 18 }) => (
  <View
    style={[
      styles.center,
      {
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1.7,
        borderColor: color,
      },
    ]}
    accessible={false}
  >
    <View style={{ width: 2, height: 2, borderRadius: 1, backgroundColor: color, marginBottom: 1.5 }} />
    <View style={{ width: 1.8, height: size * 0.28, backgroundColor: color, borderRadius: 1 }} />
  </View>
);

export const UsersIcon: React.FC<IconProps> = ({ color = '#059669', size = 16 }) => (
  <View style={[styles.center, { width: size, height: size }]} accessible={false}>
    <View
      style={{
        width: 5.5,
        height: 5.5,
        borderRadius: 2.75,
        borderWidth: 1.5,
        borderColor: color,
        marginBottom: 1,
      }}
    />
    <View
      style={{
        width: 10.5,
        height: 5,
        borderTopLeftRadius: 5,
        borderTopRightRadius: 5,
        borderWidth: 1.5,
        borderBottomWidth: 0,
        borderColor: color,
      }}
    />
  </View>
);

export const FileTextIcon: React.FC<IconProps> = ({ color = '#059669', size = 16 }) => (
  <View style={[styles.center, { width: size, height: size }]} accessible={false}>
    <View
      style={{
        width: size * 0.72,
        height: size * 0.86,
        borderWidth: 1.5,
        borderColor: color,
        borderRadius: 2.5,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2.2,
      }}
    >
      <View style={{ width: size * 0.4, height: 1.4, backgroundColor: color, borderRadius: 1 }} />
      <View style={{ width: size * 0.4, height: 1.4, backgroundColor: color, borderRadius: 1 }} />
      <View style={{ width: size * 0.28, height: 1.4, backgroundColor: color, borderRadius: 1, alignSelf: 'flex-start', marginLeft: 2 }} />
    </View>
  </View>
);

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
