module.exports = function(api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      [
        'module-resolver',
        {
          root: ['./'],
          alias: {
            '@': './',
          },
        },
      ],
      'react-native-worklets/plugin'
    ],
    overrides: [
      {
        // The map screen has some sixty layers, and all of them were sent to the
        // map again whenever anything on the screen changed. That kept a change
        // of floor waiting. The compiler sends only those that differ. It takes
        // this file alone, as no other screen has been tried with it.
        // A function, as Metro first reads this file with no file name, and a
        // pattern is an error then.
        test: (file) => /app[\\/]\(tabs\)[\\/]map\.tsx$/.test(file ?? ''),
        plugins: [
          require.resolve('babel-plugin-react-compiler', {
            paths: [require.resolve('babel-preset-expo')],
          }),
        ],
      },
    ],
  };
};