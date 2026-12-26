import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import {
  loadProcessInfoFromFile,
  resolveProcessInfoPath,
  buildJsonReport,
  buildReportPayload,
  generateJsonReport,
  generateCsvReport,
  parseTimestampSeconds,
  parseProcessInfo,
  parseReportSample,
} from '../src/lib/report';
import { parseLogSample, parseLogSamples } from '../src/lib/log_samples';

describe('log sample parser', () => {
  it.each([6, 7, 14])('accepts %s-column records', columnCount => {
    const suffix = columnCount === 6
      ? ''
      : columnCount === 7
        ? ' | 0.123s'
        : ' | 0.123s | 42 | 1 | 2 | 0.456 | 900 | 12 | 0.789';
    const sample = parseLogSample(`00:00:05 | 1 | Proc | 10MB | 100MB | 50MB${suffix}`);

    expect(sample?.columnCount).toBe(columnCount);
    expect(sample?.heapUsedMb).toBe(10);
    expect(sample?.heapCapMb).toBe(100);
    expect(sample?.rssMb).toBe(50);
    expect(sample).toMatchObject({
      hasGcData: columnCount >= 7,
      hasJitData: columnCount === 14,
      hasClassData: columnCount === 14,
    });
  });

  it('normalizes numeric and unavailable optional metrics', () => {
    const sample = parseLogSample(
      '00:00:05 | 1 | Proc | 10MB | 100MB | 50MB | N/A | N/A | bad | N/A | N/A | 0 | N/A | broken'
    );

    expect(sample).toMatchObject({
      gcTimeSeconds: null,
      jitCompiledMethods: null,
      jitFailedCompilations: null,
      jitInvalidatedCompilations: null,
      jitCompilationTimeSeconds: null,
      classesLoaded: 0,
      classesUnloaded: null,
      classLoadTimeSeconds: null,
    });
  });

  it('skips malformed records while parsing log text', () => {
    expect(parseLogSamples('header\n\nnot-a-row\n1 | 2 | 3')).toEqual([]);
  });

  it.each([0, 1, 5, 8, 13, 15])('rejects %s-column lines', columnCount => {
    expect(parseLogSample(Array(columnCount).fill('1').join(' | '))).toBeNull();
  });

  it.each(['N/A', '', 'broken', 'Infinity'])('keeps unavailable metrics null: %s', value => {
    const sample = parseLogSample(
      `5 | 1 | Proc | 10MB | 100MB | 50MB | N/A | ${Array(7).fill(value).join(' | ')}`
    );
    expect(sample).toMatchObject({
      gcTimeSeconds: null,
      jitCompiledMethods: null,
      jitFailedCompilations: null,
      jitInvalidatedCompilations: null,
      jitCompilationTimeSeconds: null,
      classesLoaded: null,
      classesUnloaded: null,
      classLoadTimeSeconds: null,
      hasGcData: false,
      hasJitData: false,
      hasClassData: false,
    });
  });

  it('treats zero metrics as available and strips time suffixes', () => {
    expect(parseLogSample(
      '5 | 1 | Proc | 0MB | 100MB | 50MB | 0s | 0 | 0 | 0 | 0.25s | 0 | 0 | 0.5s'
    )).toMatchObject({
      gcTimeSeconds: 0,
      jitCompiledMethods: 0,
      jitCompilationTimeSeconds: 0.25,
      classesLoaded: 0,
      classLoadTimeSeconds: 0.5,
      hasGcData: true,
      hasJitData: true,
      hasClassData: true,
    });
  });

  it('preserves legacy availability based on compiled methods and loaded classes', () => {
    expect(parseLogSample(
      '5 | 1 | Proc | 10MB | 100MB | 50MB | N/A | N/A | 1 | 2 | 3s | N/A | 4 | 5s'
    )).toMatchObject({ hasGcData: false, hasJitData: false, hasClassData: false });
  });
});

describe('generateCsvReport', () => {
  it.each([true, false])('preserves legacy cells with hasGcData=%s', hasGcData => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'report-csv-test-'));
    try {
      const logFile = path.join(tmpDir, 'test.log');
      const outputFile = path.join(tmpDir, 'output.csv');
      fs.writeFileSync(logFile, 'header\n\n' +
        '0 | 1 | Proc | 10MB | 100MB | 50MB\n' +
        '1 | 1 | Proc | 11MB | 100MB | 51MB | 0.1s\n' +
        'invalid\n' +
        '2 | 1 | Proc | N/A | 100MB | bad | N/A | 0 | N/A | bad | 0.25s | 0 | N/A | 0.5s\n');

      generateCsvReport(logFile, outputFile, hasGcData);

      expect(fs.readFileSync(outputFile, 'utf8').split('\n').slice(1)).toEqual([
        ['0', '1', 'Proc', '10MB', '100MB', '50MB', '', '', '', '', '', '', '', ''].join(','),
        ['1', '1', 'Proc', '11MB', '100MB', '51MB', hasGcData ? '0.1' : '', '', '', '', '', '', '', ''].join(','),
        ['2', '1', 'Proc', 'N/A', '100MB', 'bad', '', '0', '', 'bad', '0.25s', '0', '', '0.5s'].join(','),
      ]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('parseTimestampSeconds', () => {
  it('parses HH:MM:SS format', () => {
    expect(parseTimestampSeconds('00:00:00')).toBe(0);
    expect(parseTimestampSeconds('00:01:30')).toBe(90);
    expect(parseTimestampSeconds('01:00:00')).toBe(3600);
    expect(parseTimestampSeconds('00:03:23')).toBe(203);
  });

  it('parses numeric seconds', () => {
    expect(parseTimestampSeconds('0')).toBe(0);
    expect(parseTimestampSeconds('300')).toBe(300);
    expect(parseTimestampSeconds('123.5')).toBe(123.5);
  });

  it('returns 0 for invalid input', () => {
    expect(parseTimestampSeconds('')).toBe(0);
    expect(parseTimestampSeconds('invalid')).toBe(0);
  });
});

describe('parseProcessInfo', () => {
  it('parses valid records and trims surrounding whitespace', () => {
    expect(parseProcessInfo(
      ' 12345 \t GradleDaemon \t ["-XX:MaxHeapSize=2048m","-XX:+UseG1GC"] \r\n' +
        '67890\tKotlinCompileDaemon\t["-XX:MaxHeapSize=512m"]\n'
    )).toEqual({
      '12345': {
        name: 'GradleDaemon',
        vm_flags: ['-XX:MaxHeapSize=2048m', '-XX:+UseG1GC'],
      },
      '67890': { name: 'KotlinCompileDaemon', vm_flags: ['-XX:MaxHeapSize=512m'] },
    });
  });

  it('skips blank and malformed lines', () => {
    expect(parseProcessInfo(
      '\n \t \r\ninvalid-line\n123\tName\n' +
        ' \tName\t[]\n456\t \t[]\n' +
        '789\tValid\t[]\n'
    )).toEqual({ '789': { name: 'Valid', vm_flags: [] } });
    expect(parseProcessInfo('')).toEqual({});
  });

  it.each(['invalid-json', '{"flag":true}', 'null', '42', '"flag"', 'true'])(
    'uses empty vm_flags for invalid or non-array JSON: %s', vmFlagsJson => {
      expect(parseProcessInfo(`999\tName\t${vmFlagsJson}\n`)).toEqual({
        '999': { name: 'Name', vm_flags: [] },
      });
    }
  );

  it('accepts JSON arrays without filtering their elements', () => {
    expect(parseProcessInfo('123\tName\t["-XX:flag",42,null,{"flag":true}]')).toEqual({
      '123': { name: 'Name', vm_flags: ['-XX:flag', 42, null, { flag: true }] },
    });
  });

  it('keeps VM flags independent across records after invalid JSON', () => {
    expect(parseProcessInfo(
      '123\tFirst\t["-XX:flag"]\n' +
        '456\tSecond\tinvalid-json\n' +
        '789\tThird\t["-Xmx512m"]\n'
    )).toEqual({
      '123': { name: 'First', vm_flags: ['-XX:flag'] },
      '456': { name: 'Second', vm_flags: [] },
      '789': { name: 'Third', vm_flags: ['-Xmx512m'] },
    });
  });

  it('overwrites repeated PIDs with the last valid record', () => {
    expect(parseProcessInfo(
      '123\tFirst\t["-XX:flag"]\n' +
        '123\tLast\tinvalid-json\n' +
        '123\t \t[]\n'
    )).toEqual({ '123': { name: 'Last', vm_flags: [] } });
  });
});

describe('loadProcessInfoFromFile', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'report-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns empty object when process_info file does not exist', () => {
    const logFile = path.join(tmpDir, 'test.log');
    fs.writeFileSync(logFile, 'header\n');
    expect(loadProcessInfoFromFile(logFile)).toEqual({});
  });

  it('parses process_info file with vm_flags', () => {
    const logFile = path.join(tmpDir, 'build_process_watcher.log');
    const processInfoFile = path.join(tmpDir, 'build_process_watcher.process_info');
    fs.writeFileSync(logFile, 'header\n');
    fs.writeFileSync(
      processInfoFile,
      '12345\tGradleDaemon\t["-XX:MaxHeapSize=2048m","-XX:+UseG1GC"]\n' +
        '67890\tKotlinCompileDaemon\t["-XX:MaxHeapSize=512m"]\n'
    );

    const result = loadProcessInfoFromFile(logFile);
    expect(result['12345']).toEqual({
      name: 'GradleDaemon',
      vm_flags: ['-XX:MaxHeapSize=2048m', '-XX:+UseG1GC'],
    });
    expect(result['67890']).toEqual({
      name: 'KotlinCompileDaemon',
      vm_flags: ['-XX:MaxHeapSize=512m'],
    });
  });

  it('returns empty object when reading process_info fails', () => {
    const logFile = path.join(tmpDir, 'test.log');
    const processInfoFile = path.join(tmpDir, 'test.process_info');
    fs.writeFileSync(processInfoFile, '12345\tGradleDaemon\t["-Xmx2g"]\n');
    const readFile = jest.spyOn(jest.requireActual<typeof fs>('fs'), 'readFileSync')
      .mockImplementationOnce(() => { throw new Error('Permission denied'); });

    try {
      expect(loadProcessInfoFromFile(logFile)).toEqual({});
      expect(readFile).toHaveBeenCalledWith(processInfoFile, 'utf8');
    } finally {
      readFile.mockRestore();
    }
  });

  it('resolves process_info path for both .log and non-.log filenames', () => {
    expect(resolveProcessInfoPath('/tmp/results.log')).toBe('/tmp/results.process_info');
    expect(resolveProcessInfoPath('/tmp/results.txt')).toBe('/tmp/results.txt.process_info');

    const logFile = path.join(tmpDir, 'custom_output.txt');
    const processInfoFile = path.join(tmpDir, 'custom_output.txt.process_info');
    fs.writeFileSync(logFile, 'header\n');
    fs.writeFileSync(processInfoFile, '12345\tGradleDaemon\t["-Xmx2g"]\n');
    expect(loadProcessInfoFromFile(logFile)).toEqual({
      '12345': { name: 'GradleDaemon', vm_flags: ['-Xmx2g'] },
    });
  });
});

describe('generateJsonReport', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'report-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it.each([true, false])('serializes legacy and extended samples with hasGcData=%s', hasGcData => {
    const logFile = path.join(tmpDir, 'build_process_watcher.log');
    const processInfoFile = path.join(tmpDir, 'build_process_watcher.process_info');
    const outputFile = path.join(tmpDir, 'output.json');

    fs.writeFileSync(
      logFile,
      'Elapsed_Time | PID | Name | Heap_Used_MB | Heap_Capacity_MB | RSS_MB\n' +
        '\n' + // second header line (cleanup skips first 2 lines)
        '00:00:00 | 12345 | GradleDaemon | 100.0MB | 512.0MB | 256.0MB\n' +
        '00:00:05 | 12345 | GradleDaemon | 120.0MB | 512.0MB | 280.0MB\n' +
        '00:00:06 | 12345 | GradleDaemon | 125MB | 512MB | 285MB | 0.5s\n' +
        '00:00:07 | 12345 | GradleDaemon | 130MB | 512MB | 290MB | 0.75s | 42 | N/A | 0 | 0.25s | 100 | N/A | 0.125s\n'
    );
    fs.writeFileSync(
      processInfoFile,
      '12345\tGradleDaemon\t["-XX:MaxHeapSize=2048m","-XX:+UseG1GC"]\n'
    );

    generateJsonReport(logFile, outputFile, hasGcData);

    const outputText = fs.readFileSync(outputFile, 'utf8');
    const output = JSON.parse(outputText);
    expect(outputText).toBe(JSON.stringify({
      sample_fields: [
        'Timestamp', 'ElapsedTime', 'PID', 'Name', 'RSS', 'HeapUsed', 'HeapCap',
        'GCTime', 'GCTimeSeconds', 'JITCompiledMethods', 'JITFailedCompilations',
        'JITInvalidatedCompilations', 'JITCompilationTimeMs', 'ClassesLoaded',
        'ClassesUnloaded', 'ClassLoadTimeMs',
      ],
      samples: [
        [0, 0, '12345', 'GradleDaemon', 256, 100, 512,
          null, null, null, null, null, null, null, null, null],
        [5000, 5, '12345', 'GradleDaemon', 280, 120, 512,
          null, null, null, null, null, null, null, null, null],
        [6000, 6, '12345', 'GradleDaemon', 285, 125, 512,
          hasGcData ? 500 : null, hasGcData ? 0.5 : null, null, null, null, null, null, null, null],
        [7000, 7, '12345', 'GradleDaemon', 290, 130, 512,
          hasGcData ? 750 : null, hasGcData ? 0.75 : null, 42, null, 0, 250, 100, null, 125],
      ],
      process_info: {
        '12345': { name: 'GradleDaemon', vm_flags: ['-XX:MaxHeapSize=2048m', '-XX:+UseG1GC'] },
      },
      finished: true,
    }, null, 2));
    expect(output.finished).toBe(true);
    expect(output.samples).toHaveLength(4);
    expect(output.samples[0]).toEqual([
      0, 0, '12345', 'GradleDaemon', 256, 100, 512,
      null, null, null, null, null, null, null, null, null,
    ]);
    expect(output.process_info['12345']).toEqual({
      name: 'GradleDaemon',
      vm_flags: ['-XX:MaxHeapSize=2048m', '-XX:+UseG1GC'],
    });
  });

  it.each(['missing', 'unreadable'])('writes a report when the process_info sidecar is %s', sidecar => {
    const logFile = path.join(tmpDir, 'test.log');
    const outputFile = path.join(tmpDir, 'output.json');
    fs.writeFileSync(logFile, 'header\n\n0 | 999 | Proc | 10MB | 100MB | 50MB\n');
    if (sidecar === 'unreadable') {
      fs.mkdirSync(path.join(tmpDir, 'test.process_info'));
    }

    generateJsonReport(logFile, outputFile, false);

    const output = JSON.parse(fs.readFileSync(outputFile, 'utf8'));
    expect(output.process_info).toEqual({ '999': { name: 'Proc', vm_flags: [] } });
    expect(output.samples).toHaveLength(1);
    expect(output.finished).toBe(true);
  });

  it('propagates log read errors', () => {
    expect(() => generateJsonReport(
      path.join(tmpDir, 'missing.log'), path.join(tmpDir, 'output.json'), false
    )).toThrow(/ENOENT/);
  });

  it('propagates output write errors', () => {
    const logFile = path.join(tmpDir, 'test.log');
    fs.writeFileSync(logFile, 'header\n\n');
    expect(() => generateJsonReport(logFile, tmpDir, false)).toThrow(/EISDIR/);
  });
});

describe('buildReportPayload', () => {
  it.each(['N/A', '', 'broken'])(
    'preserves null optional metrics in compact samples for unavailable values: %s', value => {
      const output = buildReportPayload(
        `header\n\n5 | 1 | Proc | 10MB | 100MB | 50MB | ${Array(8).fill(value).join(' | ')}\n`,
        {}, true
      );

      expect(output.samples).toEqual([
        [5000, 5, '1', 'Proc', 50, 10, 100, null, null, null, null, null, null, null, null, null],
      ]);
    }
  );

  it.each([true, false])('preserves zero metrics and gates GC with hasGcData=%s', hasGcData => {
    const output = buildReportPayload(
      'header\n\n0 | 1 | Proc | 0MB | 0MB | 0MB | 0s | 0 | 0 | 0 | 0s | 0 | 0 | 0s\n',
      {}, hasGcData
    );

    expect(output.samples).toEqual([
      [0, 0, '1', 'Proc', 0, 0, 0, hasGcData ? 0 : null, hasGcData ? 0 : null,
        0, 0, 0, 0, 0, 0, 0],
    ]);
  });

  it.each([true, false])('preserves mixed compact samples with hasGcData=%s', hasGcData => {
    const output = buildReportPayload(
      'header\n\n' +
      '0 | 1 | Proc | 10MB | 100MB | 50MB\n' +
      'malformed\n' +
      '1 | 1 | Proc | 11MB | 100MB | 51MB | 0s\n' +
      '2 | 1 | Proc | 12MB | 100MB | 52MB | 0.5s | 42 | 0 | 0 | 0.25s | 100 | 0 | 0.75s\n',
      {}, hasGcData
    );

    expect(output.samples).toEqual([
      [0, 0, '1', 'Proc', 50, 10, 100, null, null, null, null, null, null, null, null, null],
      [1000, 1, '1', 'Proc', 51, 11, 100, hasGcData ? 0 : null, hasGcData ? 0 : null,
        null, null, null, null, null, null, null],
      [2000, 2, '1', 'Proc', 52, 12, 100, hasGcData ? 500 : null, hasGcData ? 0.5 : null,
        42, 0, 0, 250, 100, 0, 750],
    ]);
  });

  it('merges flags for sampled processes without mutating supplied metadata', () => {
    const processInfo = {
      '1': { name: 'SidecarName', vm_flags: ['-XX:+UseG1GC'] },
      '2': { name: 'Unsampled', vm_flags: ['-Xmx1g'] },
    };
    Object.values(processInfo).forEach(info => {
      Object.freeze(info.vm_flags);
      Object.freeze(info);
    });
    Object.freeze(processInfo);

    const output = buildReportPayload(
      'header\n\n' +
      '0 | 1 | FirstName | 10MB | 100MB | 50MB\n' +
      '5 | 1 | LaterName | 20MB | 100MB | 60MB\n' +
      '5 | 3 | NoMetadata | 20MB | 100MB | 60MB\n',
      processInfo, false
    );

    expect(output.process_info).toEqual({
      '1': { name: 'FirstName', vm_flags: ['-XX:+UseG1GC'] },
      '3': { name: 'NoMetadata', vm_flags: [] },
    });
    expect(output.samples[1][3]).toBe('LaterName');
    expect(processInfo).toEqual({
      '1': { name: 'SidecarName', vm_flags: ['-XX:+UseG1GC'] },
      '2': { name: 'Unsampled', vm_flags: ['-Xmx1g'] },
    });
  });

  it('skips exactly two header lines and malformed rows, preserving base metric fallbacks', () => {
    const output = buildReportPayload(
      '0 | 1 | HeaderOne | 1MB | 2MB | 3MB\n' +
      '0 | 2 | HeaderTwo | 1MB | 2MB | 3MB\n' +
      '\nnot-a-row\n1 | 2 | 3\n' +
      '-5 | 3 | Proc | bad | N/A | broken\n' +
      '1.5 | 3 | Proc | 10MB | 100MB | 50MB\n',
      {}, true
    );

    expect(output.samples).toEqual([
      [0, 0, '3', 'Proc', 0, 0, 0, null, null, null, null, null, null, null, null, null],
      [1500, 1.5, '3', 'Proc', 50, 10, 100, null, null, null, null, null, null, null, null, null],
    ]);
    expect(output.process_info).toEqual({ '3': { name: 'Proc', vm_flags: [] } });
  });

  it('builds a finished empty report when no samples are present', () => {
    const output = buildReportPayload('', { '1': { name: 'Unsampled', vm_flags: [] } }, true);

    expect(output.samples).toEqual([]);
    expect(output.process_info).toEqual({});
    expect(output.finished).toBe(true);
  });

  it('builds legacy samples with empty vm_flags when process metadata is missing', () => {
    const output = buildReportPayload(
      'Elapsed_Time | PID | Name | Heap_Used_MB | Heap_Capacity_MB | RSS_MB\n' +
        '\n' +
        '00:00:00 | 999 | SomeProcess | 50.0MB | 256.0MB | 128.0MB\n',
      {}, false
    );

    expect(Object.keys(output)).toEqual(['sample_fields', 'samples', 'process_info', 'finished']);
    expect(output.sample_fields).toEqual([
      'Timestamp', 'ElapsedTime', 'PID', 'Name', 'RSS', 'HeapUsed', 'HeapCap',
      'GCTime', 'GCTimeSeconds', 'JITCompiledMethods', 'JITFailedCompilations',
      'JITInvalidatedCompilations', 'JITCompilationTimeMs', 'ClassesLoaded',
      'ClassesUnloaded', 'ClassLoadTimeMs',
    ]);
    expect(output.finished).toBe(true);
    expect(output.samples).toEqual([[
      0, 0, '999', 'SomeProcess', 128, 50, 256,
      null, null, null, null, null, null, null, null, null,
    ]]);
    expect(output.process_info['999']).toEqual({
      name: 'SomeProcess',
      vm_flags: [],
    });
  });
});

describe('parseReportSample', () => {
  it.each([6, 7, 14])('converts %s-column records', columnCount => {
    const suffix = columnCount === 6 ? '' : columnCount === 7
      ? ' | 0.123s' : ' | 0.123s | 42 | 1 | 2 | 0.456s | 900 | 12 | 0.789s';

    expect(parseReportSample(` 00:00:05 | 1 | Proc | 10.5MB | 100MB | 50MB${suffix} `, true)).toEqual({
      Timestamp: 5000,
      ElapsedTime: 5,
      PID: '1',
      Name: 'Proc',
      RSS: 50,
      HeapUsed: 10.5,
      HeapCap: 100,
      GCTime: columnCount >= 7 ? 123 : null,
      GCTimeSeconds: columnCount >= 7 ? 0.123 : null,
      JITCompiledMethods: columnCount === 14 ? 42 : null,
      JITFailedCompilations: columnCount === 14 ? 1 : null,
      JITInvalidatedCompilations: columnCount === 14 ? 2 : null,
      JITCompilationTimeMs: columnCount === 14 ? 456 : null,
      ClassesLoaded: columnCount === 14 ? 900 : null,
      ClassesUnloaded: columnCount === 14 ? 12 : null,
      ClassLoadTimeMs: columnCount === 14 ? 789 : null,
    });
  });

  it.each([0, 1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 13, 15])('rejects %s-column lines', columnCount => {
    expect(parseReportSample(Array(columnCount).fill('1').join(' | '), true)).toBeNull();
  });

  it.each<[string, number]>([
    ['1.5', 1.5], ['-5', 0], ['invalid', 0],
  ])('normalizes timestamp %s and missing base metrics', (timestamp, seconds) => {
    expect(parseReportSample(`${timestamp} | 1 | Proc | bad | N/A | broken`, true)).toMatchObject({
      Timestamp: seconds * 1000,
      ElapsedTime: seconds,
      RSS: 0,
      HeapUsed: 0,
      HeapCap: 0,
    });
  });

  it.each([true, false])('gates GC data with hasGcData=%s', hasGcData => {
    const sample = parseReportSample(
      '00:00:00 | 1 | Proc | 10MB | 100MB | 50MB | 0.123s', hasGcData
    );

    expect(sample?.GCTime).toBe(hasGcData ? 123 : null);
    expect(sample?.GCTimeSeconds).toBe(hasGcData ? 0.123 : null);
  });

  it.each([true, false])('parses extended JIT and class loading metrics with hasGcData=%s', hasGcData => {
    const sample = parseReportSample(
      '00:00:05 | 1 | Proc | 10MB | 100MB | 50MB | 0.123s | 42 | 1 | 2 | 0.456 | 900 | 12 | 0.789',
      hasGcData
    );

    expect(sample).toMatchObject({
      Timestamp: 5000,
      ElapsedTime: 5,
      GCTime: hasGcData ? 123 : null,
      GCTimeSeconds: hasGcData ? 0.123 : null,
      JITCompiledMethods: 42,
      JITFailedCompilations: 1,
      JITInvalidatedCompilations: 2,
      JITCompilationTimeMs: 456,
      ClassesLoaded: 900,
      ClassesUnloaded: 12,
      ClassLoadTimeMs: 789,
    });
  });

  it.each([true, false])('preserves zero metrics with hasGcData=%s', hasGcData => {
    const sample = parseReportSample(
      '0 | 1 | Proc | 0MB | 0MB | 0MB | 0s | 0 | 0 | 0 | 0s | 0 | 0 | 0s',
      hasGcData
    );

    expect(sample).toEqual({
      Timestamp: 0, ElapsedTime: 0, PID: '1', Name: 'Proc', RSS: 0, HeapUsed: 0, HeapCap: 0,
      GCTime: hasGcData ? 0 : null, GCTimeSeconds: hasGcData ? 0 : null,
      JITCompiledMethods: 0, JITFailedCompilations: 0, JITInvalidatedCompilations: 0,
      JITCompilationTimeMs: 0, ClassesLoaded: 0, ClassesUnloaded: 0, ClassLoadTimeMs: 0,
    });
  });

  it.each(['N/A', '', 'broken', 'Infinity'])(
    'keeps the base sample when optional metrics are unavailable or malformed: %s', value => {
      const sample = parseReportSample(
        `00:00:05 | 1 | Proc | 10MB | 100MB | 50MB | ${value} | ${value} | bad | ${value} | ${value} | 0 | ${value} | broken`,
        true
      );

      expect(sample).toEqual({
        Timestamp: 5000, ElapsedTime: 5, PID: '1', Name: 'Proc', RSS: 50, HeapUsed: 10, HeapCap: 100,
        GCTime: value === 'Infinity' ? Infinity : null,
        GCTimeSeconds: value === 'Infinity' ? Infinity : null,
        JITCompiledMethods: null, JITFailedCompilations: null, JITInvalidatedCompilations: null,
        JITCompilationTimeMs: null, ClassesLoaded: 0, ClassesUnloaded: null, ClassLoadTimeMs: null,
      });
    }
  );
});


describe('metric measurement report compatibility', () => {
  it('matches whitespace-normalized duplicate rows to measurements in order', () => {
    const line = '5 | 42 | Proc | 10MB | 100MB | 50MB';
    const first = { jit_sampled_at_ms: 5100 };
    const second = { jit_sampled_at_ms: 5200 };
    const report = buildReportPayload(`header\n\n ${line}\r\n${line}\n`, {}, true, [
      { data: line.replace(/ /g, ''), metric_measurements: first },
      { data: line, metric_measurements: second },
    ]);

    expect(report.sample_fields[16]).toBe('MetricMeasurements');
    expect(report.samples.map(sample => sample[16])).toEqual([first, second]);
  });

  it('preserves timing records for matching log rows through packed JSON export', () => {
    const line = '00:00:05 | 42 | GradleDaemon | 10MB | 100MB | 50MB | 0s | 20 | 0 | 0 | 1 | 100 | 0 | 1';
    const log = 'Session started\nheader\n' + line + '\n';
    const times = { process_start_time_ms: 1000, jit_sampled_at_ms: 5100, classes_sampled_at_ms: 5200 };
    const report = buildJsonReport(log, {}, true, [{ data: line, metric_measurements: times }]);
    const column = report.sample_fields.indexOf('MetricMeasurements' as any);
    expect(column).toBeGreaterThan(-1);
    expect(report.samples[0][column]).toEqual(times);
    const unknown = buildJsonReport(log, {}, true, []);
    expect(unknown.samples[0][column]).toEqual({});
    expect(buildJsonReport(log, {}, true).sample_fields).not.toContain('MetricMeasurements');
  });
});

it('keeps reports usable when a metric sidecar ends with an incomplete record', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bpw-timing-report-'));
  const log = path.join(directory, 'metrics.log');
  const output = path.join(directory, 'report.json');
  try {
    fs.writeFileSync(log, 'Session\nheader\n00:00:01 | 42 | P | 1MB | 2MB | 3MB\n');
    fs.writeFileSync(log + '.measurements.jsonl', '{"data":');
    generateJsonReport(log, output, false);
    const report = JSON.parse(fs.readFileSync(output, 'utf8'));
    expect(report.samples).toHaveLength(1);
    expect(report.samples[0][report.sample_fields.indexOf('MetricMeasurements')]).toEqual({});
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

it('includes xcode_observations sidecar records without modifying JVM sample rows', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bpw-xcode-report-'));
  const log = path.join(directory, 'metrics.log');
  const output = path.join(directory, 'report.json');
  try {
    fs.writeFileSync(log, 'Session\nheader\n00:00:01 | 42 | GradleDaemon | 1MB | 2MB | 3MB\n');
    const obs = { Timestamp: 6000, ElapsedTime: 5, PID: '202', RSS: 200, PhysicalFootprintMB: 300, ProcessStartTimeMs: 1500, Kind: 'build_service' };
    fs.writeFileSync(log + '.xcode.jsonl', JSON.stringify(obs) + '\n');
    generateJsonReport(log, output, false);
    const report = JSON.parse(fs.readFileSync(output, 'utf8'));
    expect(report.samples).toHaveLength(1);
    expect(report.xcode_observations).toEqual([obs]);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});
